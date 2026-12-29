---
created: 2026-12-29
type: bug
priority: P2
---
# STATUS pill link is default blue on near-black (1.81:1)

Source: `.planning/audits/drift-2026-12-29.md`, finding 5.

`index.html:109` has a link inside `.status b` with no colour rule.

## Do
Give it the existing accent token and keep the underline, so it still reads as a link beside accent-coloured text.

## Done when
Link and visited contrast on `#1c1c1f` are at least 4.5:1, checked at 320 px in both languages.
