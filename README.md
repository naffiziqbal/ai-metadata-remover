# AI Metadata Remover

A free browser tool that strips the metadata AI tools write into images: **C2PA Content Credentials**, **IPTC AI tags**
(`digitalSourceType: trainedAlgorithmicMedia`), XMP and EXIF. That metadata is what Instagram and Facebook read to show
the "AI info" label.

**Live:** [metadata.nexusbenders.bd](https://metadata.nexusbenders.bd) · by [Nexus Benders](https://nexusbenders.bd)

![Screenshot](public/og.png)

## How it works

- **Lossless for JPEG, PNG and WebP.** The file is parsed and every metadata block is dropped; the compressed image
  data is copied byte for byte. Colour profiles (ICC, sRGB, gamma) are kept.
  - JPEG: drops APP1 (EXIF, XMP), APP11 (C2PA / JUMBF), APP13 (IPTC), other APPn and COM. Keeps JFIF, ICC, Adobe.
  - PNG: keeps only the chunks needed to draw the image (IHDR, PLTE, IDAT, tRNS, colour chunks, APNG chunks, IEND).
    Drops `caBX` (C2PA), `iTXt`/`tEXt`/`zTXt`, `eXIf`, `tIME` and anything else.
  - WebP: drops `EXIF`, `XMP ` and `C2PA` chunks, clears the VP8X flags and fixes the RIFF size.
- **Everything else** (AVIF, HEIC, GIF, JPEGs that need EXIF rotation, or "Deep clean" mode) is redrawn on a canvas and
  saved again.
- After cleaning, the output is scanned again for AI markers. The page shows **Clean** only when none remain.
- Runs entirely in the browser. There is no server code: the Worker only serves static files.

## Files

- `public/strip.js`: the parser and stripper. No dependencies, no network. Works in browsers and Node 20+.
- `public/app.js`: the page UI (drop, paste, batch, download).
- `public/index.html`: the page, plain HTML with no build step, so crawlers read all of it.
- `public/_headers`: security headers (CSP, HSTS) and caching.
- `test/strip.test.mjs`: builds tagged PNG, JPEG and WebP files and checks they come out clean and intact.
- `SEO-AUDIT.md`: the SEO audit and what was done about it.

## Run it

```bash
npm install
npm test               # unit tests
npx wrangler dev       # http://localhost:8787
npx wrangler deploy    # deploys to metadata.nexusbenders.bd
```

To deploy to your own Cloudflare account, change or remove the `routes` custom domain in `wrangler.toml`.

## Limits

This removes metadata only. Invisible watermarks inside the pixels (such as Google SynthID) and platforms' own AI
classifiers are not affected. Platform rules on disclosing realistic AI-generated content still apply.

## License

MIT
