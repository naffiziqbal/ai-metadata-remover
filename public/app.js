import { formatBytes, stripMetadata } from "./strip.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const cleanName = (name, ext) => `${name.replace(/\.[^.]+$/, "") || "image"}-clean.${ext}`;

const drop = $("drop");
const input = $("file");
const list = $("results");
/** id -> { li, urls: string[], download?: { url, name } } */
const items = new Map();
let nextId = 0;

function isImage(f) {
  return f.type.startsWith("image/") || /\.(heic|heif|avif)$/i.test(f.name);
}

function refresh() {
  const ready = [...items.values()].filter((i) => i.download);
  $("results-wrap").hidden = items.size === 0;
  $("count").textContent = `${items.size} image${items.size === 1 ? "" : "s"}`;
  $("all").hidden = ready.length < 2;
  $("all").textContent = `Download all (${ready.length})`;
  drop.classList.toggle("compact", items.size > 0);
}

function remove(id) {
  const item = items.get(id);
  if (!item) return;
  item.urls.forEach((u) => URL.revokeObjectURL(u));
  item.li.remove();
  items.delete(id);
  refresh();
}

function row(file) {
  const id = String(nextId++);
  const li = document.createElement("li");
  li.className = "item";
  const preview = URL.createObjectURL(file);
  li.innerHTML = `<img src="${preview}" alt="" width="96" height="96" loading="lazy">
    <div class="body">
      <p class="name"><b>${esc(file.name)}</b> <span class="size">${formatBytes(file.size)}</span></p>
      <p class="status muted">Cleaning…</p>
    </div>
    <button type="button" class="remove" aria-label="Remove ${esc(file.name)}" title="Remove">
      <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>
    </button>`;
  li.querySelector(".remove").addEventListener("click", () => remove(id));
  list.prepend(li);
  items.set(id, { li, urls: [preview] });
  refresh();
  return id;
}

function render(id, file, r) {
  const item = items.get(id);
  if (!item) return; // removed while it was being cleaned
  const url = URL.createObjectURL(r.blob);
  const name = cleanName(file.name, r.ext);
  item.urls.push(url);
  item.download = { url, name };
  const ai = r.removed.some((x) => x.ai);
  const ok = r.remaining.length === 0;
  const summary = ai ? "AI labels found and removed" : r.removed.length ? "Metadata removed, no AI labels found" : "No metadata found";
  item.li.querySelector(".status").outerHTML = `
    <p class="status"><span class="badge ${ok ? "ok" : "bad"}">${ok ? "Clean" : "Check failed"}</span>
      <span class="muted">${summary} · ${r.method === "lossless" ? "lossless, pixels untouched" : "re-encoded"} · ${formatBytes(r.blob.size)}</span></p>
    ${r.removed.length ? `<ul class="found">${r.removed.map((x) => `<li class="${x.ai ? "ai" : ""}"><i>${x.ai ? "✕" : "–"}</i> ${esc(x.label)} <span>(${esc(x.detail)})</span></li>`).join("")}</ul>` : ""}
    ${ok ? "" : `<p class="err">Still found: ${esc(r.remaining.join(", "))}. Turn on Deep clean and try again.</p>`}
    <a class="btn ghost small" href="${url}" download="${esc(name)}">Download clean image</a>`;
  refresh();
}

async function handle(files) {
  const images = [...files].filter(isImage);
  for (const file of images) {
    const id = row(file);
    try {
      render(id, file, await stripMetadata(file, { forceReencode: $("deep").checked }));
    } catch (e) {
      items.get(id)?.li.querySelector(".status").replaceWith(Object.assign(document.createElement("p"), { className: "err", textContent: e?.message || "Could not read this image." }));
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

$("clear").addEventListener("click", () => [...items.keys()].forEach(remove));
$("all").addEventListener("click", async () => {
  for (const { download } of items.values()) {
    if (!download) continue;
    const a = document.createElement("a");
    a.href = download.url;
    a.download = download.name;
    a.click();
    await new Promise((r) => setTimeout(r, 250)); // browsers block bursts of downloads
  }
});
