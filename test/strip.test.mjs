// Builds small PNG, JPEG and WebP files tagged the way AI tools tag them, strips them,
// and checks that the AI markers are gone and the image data is untouched.
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { stripMetadata } from "../public/strip.js";

const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
const pngChunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const jpgSeg = (m, d) => { const h = Buffer.from([0xff, m, 0, 0]); h.writeUInt16BE(d.length + 2, 2); return Buffer.concat([h, d]); };
const riff = (t, d) => { const h = Buffer.alloc(8); h.write(t); h.writeUInt32LE(d.length, 4); return Buffer.concat([h, d, Buffer.alloc(d.length & 1)]); };

const XMP = "<x:xmpmeta><Iptc4xmpExt:DigitalSourceType>http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia</Iptc4xmpExt:DigitalSourceType></x:xmpmeta>";
const C2PA = "jumbc2pa.manifest claim_generator=ChatGPT OpenAI";

const idat = zlib.deflateSync(Buffer.from([0, 255, 0, 0]));
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  pngChunk("IHDR", Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0])),
  pngChunk("sRGB", Buffer.from([0])),
  pngChunk("iTXt", Buffer.from("XML:com.adobe.xmp\0\0\0\0\0" + XMP)),
  pngChunk("caBX", Buffer.from(C2PA)),
  pngChunk("IDAT", idat),
  pngChunk("IEND", Buffer.alloc(0)),
]);

const scan = Buffer.from([0xff, 0xda, 0, 2, 1, 2, 3, 4, 0xff, 0xd9]);
const jpg = Buffer.concat([
  Buffer.from([0xff, 0xd8]),
  jpgSeg(0xe0, Buffer.from("JFIF\0\x01\x01\0\0\x01\0\x01\0\0", "latin1")),
  jpgSeg(0xe1, Buffer.from("http://ns.adobe.com/xap/1.0/\0" + XMP)),
  jpgSeg(0xeb, Buffer.from("JP\0\x01" + C2PA)),
  jpgSeg(0xe2, Buffer.from("ICC_PROFILE\0\x01\x01profile")),
  jpgSeg(0xfe, Buffer.from("made with gpt-image-1")),
  scan,
]);

const vp8x = Buffer.alloc(10); vp8x[0] = 0x0c; // EXIF + XMP flags set
const webpBody = Buffer.concat([riff("VP8X", vp8x), riff("VP8L", Buffer.from("pixels!")), riff("EXIF", Buffer.from("Software=OpenAI")), riff("XMP ", Buffer.from(XMP)), riff("C2PA", Buffer.from(C2PA))]);
const webpHead = Buffer.alloc(12); webpHead.write("RIFF"); webpHead.writeUInt32LE(webpBody.length + 4, 4); webpHead.write("WEBP", 8);
const webp = Buffer.concat([webpHead, webpBody]);

let failed = 0;
async function test(name, fn) {
  try { await fn(); console.log("✓", name); } catch (e) { failed++; console.log("✗", name, "\n ", e.message); }
}
const run = async (buf, name) => {
  const r = await stripMetadata(new File([buf], name));
  return { r, out: Buffer.from(await r.blob.arrayBuffer()) };
};

await test("PNG: removes C2PA and XMP, keeps pixels and colour chunk", async () => {
  const { r, out } = await run(png, "a.png");
  assert.equal(r.method, "lossless");
  assert.deepEqual(r.remaining, []);
  assert.ok(r.removed.every((x) => x.ai));
  assert.ok(out.includes(Buffer.from("sRGB")) && out.includes(idat));
  assert.ok(!out.includes(Buffer.from("caBX")) && !out.includes(Buffer.from("iTXt")));
});

await test("JPEG: removes APP1 XMP, APP11 C2PA and comment, keeps JFIF, ICC and scan", async () => {
  const { r, out } = await run(jpg, "a.jpg");
  assert.equal(r.method, "lossless");
  assert.deepEqual(r.remaining, []);
  assert.equal(r.removed.length, 3);
  assert.ok(out.includes(Buffer.from("JFIF")) && out.includes(Buffer.from("ICC_PROFILE")));
  assert.ok(out.subarray(-scan.length).equals(scan));
});

await test("WebP: removes EXIF, XMP, C2PA, clears VP8X flags, fixes RIFF size", async () => {
  const { r, out } = await run(webp, "a.webp");
  assert.equal(r.method, "lossless");
  assert.deepEqual(r.remaining, []);
  assert.equal(r.removed.length, 3);
  assert.equal(out.readUInt32LE(4), out.length - 8);
  assert.equal(out[20] & 0x0c, 0);
  assert.ok(out.includes(Buffer.from("VP8Lpixels")) || out.includes(Buffer.from("pixels!")));
});

await test("Clean file: nothing removed, output identical", async () => {
  const plain = Buffer.concat([png.subarray(0, 33), pngChunk("IDAT", idat), pngChunk("IEND", Buffer.alloc(0))]);
  const { r, out } = await run(plain, "b.png");
  assert.equal(r.removed.length, 0);
  assert.ok(out.equals(plain));
});

process.exit(failed ? 1 : 0);
