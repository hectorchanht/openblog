---
created: 2026-12-29
type: docs
priority: P3
---
# Add a short CLAUDE.md

Source: `.planning/audits/drift-2026-12-29.md`, finding 8.

## Do
Cover only what a session gets wrong without it:
- New site file: add it to the `_routes.json` allowlist (dawn-publish `sync`), otherwise it answers 404.
- Do not edit synced files: `functions/_middleware.js`, `.smoke/check-site.py`, `404.html`, the `dawn-chrome` blocks and the analytics module in `index.html`. Name the source of each.
- The test, smoke and chrome check commands.
- An inlined shared file gets a CI drift check in the same commit.

Follow `~/.claude/claude-md-standard.md`.

## Done when
CLAUDE.md is committed and every command in it has been run.
