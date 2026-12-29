---
created: 2026-12-29
type: bug
priority: P1
---
# Replace the stale analytics copy (v1.1.0) with the shared module (v1.5.0)

Source: `.planning/audits/drift-2026-12-29.md`, finding 1.

`index.html:152-349` is an old copy of `hectorchanht/dawn-analytics` `browser/dawn-analytics.js`. It lacks the IP guardrails and loses `session_end` and short visits.

## Do
1. Inline the current shared file byte for byte; keep the `DA.init` block below it. Do not patch the old copy.
2. v1.3.0+ also sends client `error` events by default: keep them or pass `errors: false`, on purpose.
3. Add `check-inline.mjs` to CI, fetched like the dawn-chrome component.
4. Update `test/page.test.mjs`: remove the `LOST` todo marks; `duration_bucket` is now `duration_s`.

## Done when
`check-inline.mjs` exits 0 on `index.html` and on the live page, and both `LOST` tests pass as normal tests.
