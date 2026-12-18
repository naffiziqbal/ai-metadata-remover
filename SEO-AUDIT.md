# SEO audit: metadata.nexusbenders.bd

Date: 18 December 2026 · Page: `https://metadata.nexusbenders.bd/` (single-page tool)

## Search intent and keywords

People who hit this problem search for the symptom ("AI info" label) or the fix ("remove metadata"). The page targets
both, with the technical terms as supporting keywords.

| Priority | Query cluster | Where it's targeted |
|---|---|---|
| Primary | remove AI metadata from images, AI metadata remover | Title, H1, meta description, URL name |
| Secondary | remove C2PA metadata, remove Content Credentials | Title, chips, H2 "What gets removed", table |
| Secondary | remove AI info label Instagram / Facebook | Lede, H2 "Why Instagram and Facebook label…", FAQ |
| Long tail | ChatGPT image metadata, trainedAlgorithmicMedia, IPTC digital source type | Explainer, table, FAQ |

## Findings and fixes

| Area | Check | Status |
|---|---|---|
| Crawlability | Full content in server HTML (no JS needed to read it) | ✅ Plain static HTML; only the tool itself needs JS |
| | `robots.txt` allows all, lists sitemap | ✅ |
| | `sitemap.xml` with `lastmod` | ✅ |
| | Real 404 status for unknown URLs (no soft 404s) | ✅ `not_found_handling = "404-page"`, page is `noindex` |
| Indexing | Self-referencing canonical | ✅ `https://metadata.nexusbenders.bd/` |
| | `robots` meta: index, follow, `max-image-preview:large` | ✅ |
| On-page | Title 50–60 chars, primary query first, brand last | ✅ 59 chars: "Remove AI Metadata from Images (C2PA, IPTC) · Nexus Benders" |
| | Meta description 140–160 chars with the benefit | ✅ 157 chars |
| | One H1 matching the primary query | ✅ "Remove AI metadata from your images" |
| | Logical H2/H3 outline | ✅ 7 H2, 5 H3 |
| | Enough content to rank, not just a widget | ✅ ~720 words: how-to, why, what's removed, limits, FAQ |
| | Images have alt text and dimensions | ✅ |
| Structured data | JSON-LD `@graph`: Organization, WebSite, WebApplication (free Offer), FAQPage | ✅ Valid JSON. FAQ rich results are limited to some sites now, but the markup still helps AI answers |
| | Organization `@id` matches nexusbenders.bd | ✅ Links the tool to the brand entity |
| Social | Open Graph + Twitter card, 1200×630 image with alt | ✅ `og.png` |
| AI search (GEO) | `llms.txt` with a factual summary | ✅ |
| | Answers phrased as direct, quotable sentences | ✅ FAQ and explainer |
| Performance | HTML ≈ 7 KB gzipped, CSS inline, JS ≈ 14 KB as deferred modules, no images above the fold | ✅ |
| | Fonts: preconnect + `display=swap` | ✅ |
| Security / trust | HTTPS, HSTS, CSP, `nosniff`, `frame-ancestors 'none'` | ✅ `public/_headers` |
| | Clear privacy statement (nothing uploaded) | ✅ Next to the drop zone and in FAQ |
| Accessibility | Skip link, keyboard-operable drop zone, focus styles, `aria-live` results | ✅ |
| Internal links | Tools menu and footer link both tools and the main site; main site links back | ✅ Header dropdown on nexusbenders.bd, check.nexusbenders.bd and here |
| Duplicate content | Old copy at nexusbenders.bd/tools/ai-metadata-remover | ✅ 308 redirect to this site, removed from the main sitemap |

## After launch

1. Add `metadata.nexusbenders.bd` as a property in Google Search Console and Bing Webmaster Tools, and submit
   `sitemap.xml`. (A Domain property for `nexusbenders.bd` already covers it, if you have one.)
2. Request indexing for the home page in Search Console.
3. Ping IndexNow: the main site has `npm run indexnow`; add this URL to it or submit it once by hand.
4. Get a few links: list it in free-tool directories, answer "how to remove AI info on Instagram" questions on
   Reddit/Quora with an honest mention, and link it from a blog post on nexusbenders.bd.
5. In 4–6 weeks, check Search Console queries and adjust the title and H2s toward what people actually search.

## Not done (and why)

- **Separate landing pages per platform** ("remove AI info Instagram", "…Facebook", "…Threads"): worth doing once
  Search Console shows which queries get impressions. Thin near-duplicate pages now would hurt more than help.
- **Analytics**: none added. The main site uses Plausible only if configured; add the same script here if wanted
  (update the CSP in `_headers`).
