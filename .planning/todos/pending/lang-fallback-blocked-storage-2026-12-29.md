---
created: 2026-12-29
type: bug
priority: P3
---
# Chinese browser with blocked storage gets English

Source: `.planning/audits/drift-2026-12-29.md`, finding 6.

`index.html:148`: `localStorage.getItem` throws, so `navigator.language` in the same `try` is never read.

## Do
Read storage in its own `try`, then fall back to `navigator.language`.

## Done when
`test/page.test.mjs:90` passes with its `todo` mark removed.
