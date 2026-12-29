---
created: 2026-12-29
type: docs
priority: P2
---
# README says "no trackers", but the page runs PostHog

Source: `.planning/audits/drift-2026-12-29.md`, finding 3.

`README.md:9` and `README.en.md:9` are false since `db31817` (2026-11-30).

## Do
Say what is true in both languages: anonymous PostHog analytics, no cookies, Do Not Track respected. Mention an opt-out only once it works (`analytics-opt-out-missing-2026-12-29`).

## Done when
Neither README claims there are no trackers.
