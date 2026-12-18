/**
 * Removes the metadata that platforms read to label an image as AI-generated:
 * C2PA / Content Credentials manifests (JUMBF), XMP and IPTC with
 * `digitalSourceType: trainedAlgorithmicMedia`, EXIF, and text chunks.
 *
 * JPEG, PNG and WebP are cleaned losslessly: the metadata blocks are dropped and
 * the compressed pixel data is copied byte for byte. Other formats are redrawn
 * through a canvas, which keeps only pixels.
 *
 * No network access. Works in browsers and in Node 20+ (except the canvas fallback).
 */

const AI_MARKERS = [
  { pattern: /c2pa/i, label: "C2PA / Content Credentials" },
  { pattern: /jumb/, label: "JUMBF manifest box" },
  { pattern: /compositeWithTrainedAlgorithmicMedia/, label: "IPTC: AI-edited (composite)" },
  { pattern: /trainedAlgorithmicMedia/, label: "IPTC: AI-generated" },
  { pattern: /algorithmicMedia/, label: "IPTC: algorithmic media" },
  { pattern: /OpenAI|ChatGPT|DALL[·-]?E|GPT-4o|gpt-image/i, label: "OpenAI / ChatGPT signature" },
  { pattern: /Adobe Firefly|Firefly/i, label: "Adobe Firefly signature" },
  { pattern: /Midjourney/i, label: "Midjourney signature" },
  { pattern: /Gemini|Imagen|Google AI/i, label: "Google AI signature" },
  { pattern: /Stable Diffusion|stability\.ai/i, label: "Stable Diffusion signature" },
  { pattern: /Microsoft Designer|Bing Image Creator/i, label: "Microsoft AI signature" },
];

/** Bytes as a latin1 string, so text markers can be found with a regex. */
function asText(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return s;
}

export function scanAiMarkers(bytes) {
  const text = asText(bytes);
  return AI_MARKERS.filter((m) => m.pattern.test(text)).map((m) => m.label);
}

export function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

function describe(bytes, label) {
  const markers = scanAiMarkers(bytes);
  return { label, detail: formatBytes(bytes.length) + (markers.length ? ` · ${markers.join(", ")}` : ""), ai: markers.length > 0 };
}

function concat(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

const startsWith = (bytes, offset, text) => {
  for (let i = 0; i < text.length; i++) if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  return true;
};

/* ---------------------------------- JPEG ---------------------------------- */

/** EXIF orientation (1–8), or 1 when absent. Dropping EXIF would lose it. */
function jpegOrientation(seg) {
  const t = 10; // after marker, length and "Exif\0\0"
  if (!startsWith(seg, 4, "Exif\0\0") || seg.length < t + 8) return 1;
  const little = seg[t] === 0x49;
  const v = new DataView(seg.buffer, seg.byteOffset, seg.byteLength);
  const u16 = (o) => v.getUint16(t + o, little);
  const ifd = v.getUint32(t + 4, little);
  if (t + ifd + 2 > seg.length) return 1;
  const count = u16(ifd);
  for (let i = 0; i < count; i++) {
    const e = ifd + 2 + i * 12;
    if (t + e + 12 > seg.length) break;
    if (u16(e) === 0x0112) return u16(e + 8);
  }
  return 1;
}

function stripJpeg(bytes) {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const keep = [bytes.subarray(0, 2)];
  const removed = [];
  let orientation = 1;
  let i = 2;

  while (i + 4 <= bytes.length) {
    if (bytes[i] !== 0xff) return null;
    const marker = bytes[i + 1];
    if (marker === 0xff) {
      i++; // fill byte
      continue;
    }
    // Start of scan: everything from here on is image data.
    if (marker === 0xda) {
      keep.push(bytes.subarray(i));
      return { out: concat(keep), removed, orientation };
    }
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    const seg = bytes.subarray(i, i + 2 + len);
    i += 2 + len;

    let drop = false;
    let label = "";
    if (marker === 0xfe) {
      drop = true;
      label = "JPEG comment";
    } else if (marker >= 0xe0 && marker <= 0xef) {
      const n = marker - 0xe0;
      const needed =
        (n === 0 && startsWith(seg, 4, "JFIF")) || // JFIF header
        (n === 2 && startsWith(seg, 4, "ICC_PROFILE")) || // colour profile
        (n === 14 && startsWith(seg, 4, "Adobe")); // colour transform flag
      if (!needed) {
        drop = true;
        if (n === 1 && startsWith(seg, 4, "Exif")) {
          label = "EXIF";
          orientation = jpegOrientation(seg);
        } else if (n === 1) label = "XMP";
        else if (n === 11) label = "C2PA manifest (APP11 / JUMBF)";
        else if (n === 13) label = "IPTC / Photoshop";
        else label = `APP${n} segment`;
      }
    }
    if (drop) removed.push(describe(seg, label));
    else keep.push(seg);
  }
  return null;
}

/* ----------------------------------- PNG ---------------------------------- */

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
// Chunks needed to draw the image correctly. Everything else is metadata.
const PNG_KEEP = new Set([
  "IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB", "iCCP", "sBIT", "pHYs", "bKGD", "cICP", "mDCv", "cLLi",
  "acTL", "fcTL", "fdAT",
]);
const PNG_LABELS = {
  caBX: "C2PA manifest (caBX)",
  eXIf: "EXIF",
  iTXt: "Text / XMP (iTXt)",
  tEXt: "Text (tEXt)",
  zTXt: "Compressed text (zTXt)",
  tIME: "Timestamp (tIME)",
};

function stripPng(bytes) {
  if (!PNG_SIG.every((b, i) => bytes[i] === b)) return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const keep = [bytes.subarray(0, 8)];
  const removed = [];
  let i = 8;
  while (i + 12 <= bytes.length) {
    const len = v.getUint32(i);
    const type = String.fromCharCode(...bytes.subarray(i + 4, i + 8));
    const chunk = bytes.subarray(i, i + 12 + len);
    i += 12 + len;
    if (PNG_KEEP.has(type)) keep.push(chunk);
    else removed.push(describe(chunk, PNG_LABELS[type] ?? `${type} chunk`));
    if (type === "IEND") break;
  }
  return { out: concat(keep), removed };
}

/* ---------------------------------- WebP ---------------------------------- */

function stripWebp(bytes) {
  if (!startsWith(bytes, 0, "RIFF") || !startsWith(bytes, 8, "WEBP")) return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const keep = [];
  const removed = [];
  let vp8x = null;
  let i = 12;
  while (i + 8 <= bytes.length) {
    const type = String.fromCharCode(...bytes.subarray(i, i + 4));
    const len = v.getUint32(i + 4, true);
    const chunk = bytes.subarray(i, i + 8 + len + (len & 1));
    i += chunk.length;
    if (type === "EXIF" || type === "XMP " || type === "C2PA") {
      removed.push(describe(chunk, type === "C2PA" ? "C2PA manifest" : type.trim()));
    } else if (type === "VP8X") {
      vp8x = chunk.slice(); // copy: flags are edited below
      keep.push(vp8x);
    } else keep.push(chunk);
  }
  if (vp8x) vp8x[8] &= ~(0x08 | 0x04); // clear EXIF and XMP flags
  const body = concat(keep);
  const header = new Uint8Array(12);
  header.set(bytes.subarray(0, 12));
  new DataView(header.buffer).setUint32(4, body.length + 4, true);
  return { out: concat([header, body]), removed };
}

/* ------------------------------ Canvas fallback ---------------------------- */

async function reencode(file, preferJpeg) {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available in this browser.");
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const type = preferJpeg ? "image/jpeg" : "image/png";
  const blob = await new Promise((res) => canvas.toBlob(res, type, 0.95));
  if (!blob) throw new Error("Could not encode this image.");
  return { blob, ext: preferJpeg ? "jpg" : "png" };
}

/* ---------------------------------- Entry --------------------------------- */

/**
 * @param {Blob} file
 * @param {{ forceReencode?: boolean }} [opts]
 * @returns {Promise<{ blob: Blob, ext: string, method: "lossless" | "re-encoded",
 *   removed: { label: string, detail: string, ai: boolean }[], remaining: string[] }>}
 */
export async function stripMetadata(file, opts = {}) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const before = scanAiMarkers(bytes);

  let lossless = null;
  if (!opts.forceReencode) {
    const jpeg = stripJpeg(bytes);
    // A rotated photo relies on its EXIF orientation; redraw it so it stays upright.
    if (jpeg && jpeg.orientation === 1) lossless = { ...jpeg, mime: "image/jpeg", ext: "jpg" };
    const png = !jpeg && stripPng(bytes);
    if (png) lossless = { ...png, mime: "image/png", ext: "png" };
    const webp = !jpeg && !png && stripWebp(bytes);
    if (webp) lossless = { ...webp, mime: "image/webp", ext: "webp" };
  }

  if (lossless) {
    return {
      blob: new Blob([lossless.out], { type: lossless.mime }),
      ext: lossless.ext,
      method: "lossless",
      removed: lossless.removed,
      remaining: scanAiMarkers(lossless.out),
    };
  }

  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
  const { blob, ext } = await reencode(file, isJpeg);
  return {
    blob,
    ext,
    method: "re-encoded",
    removed: [
      {
        label: "All metadata (image redrawn from pixels)",
        detail: before.length ? before.join(", ") : "no AI markers found",
        ai: before.length > 0,
      },
    ],
    remaining: scanAiMarkers(new Uint8Array(await blob.arrayBuffer())),
  };
}
