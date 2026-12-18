import { formatBytes, stripMetadata } from "./strip.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const cleanName = (name, ext) => `${name.replace(/\.[^.]+$/, "") || "image"}-clean.${ext}`;

const drop = $("drop");
const input = $("file");
const list = $("results");
const done = []; // { url, name }

function isImage(f) {
  return f.type.startsWith("image/") || /\.(heic|heif|avif)$/i.test(f.name);
}

function row(file) {
  const li = document.createElement("li");
  li.className = "item";
  const preview = URL.createObjectURL(file);
  li.innerHTML = `<img src="${preview}" alt="" width="96" height="96" loading="lazy">
    <div class="body">
      <p class="name"><b>${esc(file.name)}</b> <span class="size">${formatBytes(file.size)}</span></p>
      <p class="status muted">Cleaning…</p>
    </div>`;
  list.prepend(li);
  return li;
}

function render(li, file, r) {
  const url = URL.createObjectURL(r.blob);
  const name = cleanName(file.name, r.ext);
  done.push({ url, name });
  const ai = r.removed.some((x) => x.ai);
  const ok = r.remaining.length === 0;
  const summary = ai ? "AI labels found and removed" : r.removed.length ? "Metadata removed, no AI labels found" : "No metadata found";
  li.querySelector(".status").outerHTML = `
    <p class="status"><span class="badge ${ok ? "ok" : "bad"}">${ok ? "Clean" : "Check failed"}</span>
      <span class="muted">${summary} · ${r.method === "lossless" ? "lossless, pixels untouched" : "re-encoded"} · ${formatBytes(r.blob.size)}</span></p>
    ${r.removed.length ? `<ul class="found">${r.removed.map((x) => `<li class="${x.ai ? "ai" : ""}"><i>${x.ai ? "✕" : "–"}</i> ${esc(x.label)} <span>(${esc(x.detail)})</span></li>`).join("")}</ul>` : ""}
    ${ok ? "" : `<p class="err">Still found: ${esc(r.remaining.join(", "))}. Turn on Deep clean and try again.</p>`}
    <a class="btn ghost small" href="${url}" download="${esc(name)}">Download clean image</a>`;
  $("all").hidden = done.length < 2;
  $("all").textContent = `Download all (${done.length})`;
}

async function handle(files) {
  const images = [...files].filter(isImage);
  if (!images.length) return;
  $("results-wrap").hidden = false;
  for (const file of images) {
    const li = row(file);
    try {
      render(li, file, await stripMetadata(file, { forceReencode: $("deep").checked }));
    } catch (e) {
      li.querySelector(".status").outerHTML = `<p class="err">${esc(e?.message || "Could not read this image.")}</p>`;
    }
  }
}

drop.addEventListener("click", () => input.click());
drop.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    input.click();
  }
});
input.addEventListener("change", () => {
  handle(input.files);
  input.value = "";
});
["dragenter", "dragover"].forEach((t) =>
  drop.addEventListener(t, (e) => {
    e.preventDefault();
    drop.classList.add("over");
  }),
);
["dragleave", "drop"].forEach((t) => drop.addEventListener(t, () => drop.classList.remove("over")));
drop.addEventListener("drop", (e) => {
  e.preventDefault();
  handle(e.dataTransfer.files);
});
// Paste an image straight from the clipboard.
window.addEventListener("paste", (e) => {
  const files = [...(e.clipboardData?.files ?? [])];
  if (files.length) handle(files);
});

$("all").addEventListener("click", async () => {
  for (const { url, name } of done) {
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    await new Promise((r) => setTimeout(r, 250)); // browsers block bursts of downloads
  }
});
