---
created: 2026-12-29
type: seo
priority: P3
---
# Add JSON-LD structured data to the landing page

Source: `.planning/audits/drift-2026-12-29.md`, finding 9.

`index.html` has title, description, canonical and social tags but no `application/ld+json`.

## Do
Add one small block (WebSite or SoftwareApplication, publisher Dawn Studio) with only facts already on the page. No ratings or prices.

## Done when
The block parses, passes a schema validator, and its URL equals the canonical URL.
