---
created: 2026-12-29
type: infra
priority: P2
---
# Run every test file in CI

Source: `.planning/audits/drift-2026-12-29.md`, finding 4.

Only `test/icons.test.mjs` runs (`.github/workflows/icons.yml:14`). `publish`, `page` and `dawn-chrome` tests run nowhere.

## Do
Run `node --test 'test/*.test.mjs'` on push and pull request. `publish.test.mjs` needs `module.registerHooks`, so use Node 24 as `dawn-publish.yml` does; `icons.yml` pins 22 and `dawn-chrome.yml` pins 20. It also needs `git ls-files`, so keep the checkout step.

## Done when
A CI run lists all four files, and a deliberately broken assertion on a branch turns it red.
