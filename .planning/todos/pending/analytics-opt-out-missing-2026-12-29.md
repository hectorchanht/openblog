---
created: 2026-12-29
type: bug
priority: P1
---
# Give visitors a working analytics opt-out on this site

Source: `.planning/audits/drift-2026-12-29.md`, finding 2.

`index.html:150` promises an opt-out "in footer/settings", but no control exists. The switch on dawnstudio.app/privacy is stored per origin and does not reach this subdomain.

## Do
- Add a control here that calls `DA.setOptOut`. Better: put it in the shared dawn-chrome footer, since any Dawn site on its own subdomain is likely to have the same gap (check that first).

## Done when
A test turns the control on and sees no further events after a reload.
