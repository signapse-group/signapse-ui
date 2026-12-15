# SIGN-316 Notes render evidence

Captured on 2026-12-15 from the candidate component with the offline FE fixture renderer. The screenshots use the dark theme and locally built Geist fonts.

The rendered Notes implementation is from commit `255d7d4` before syncing the current `dev` base. The Notes component, editor mode, toolbar and styles used for the affected compositions are unchanged in the rebased candidate. The base sync brought in unrelated economic-calendar and workflow changes.

| File                     | Source reference                       | State and viewport                              |
| ------------------------ | -------------------------------------- | ----------------------------------------------- |
| `draft-wide.png`         | SIGN-40 attachment 10427, `EoB3.png`   | New-note draft with existing notes at 1520×1024 |
| `list-editor-wide.png`   | SIGN-40 attachment 10428, `eh5uV.png`  | Selected note beside the list at 1520×1024      |
| `delete-menu-wide.png`   | SIGN-40 attachment 10429, `t9OZUI.png` | Note action menu at 1520×1024                   |
| `list-editor-mobile.png` | SIGN-40 attachment 10430, `ev1pX.png`  | List above the editor at 390×844                |

The comparison confirms the draft remains above saved notes, nullable titles use the readable “Untitled note” label, desktop keeps the list beside the editor, and mobile places the list above the editor. The Delete menu remains attached to its note row. The personal-notes toolbar reflows to two rows on mobile, matching the source composition.

The Notes component, Plate editor, shared wrappers and styles are from the candidate. Notes content, permissions, API actions and the surrounding dashboard shell are synthetic. The render is offline evidence for composition and reflow. It does not verify Clerk authentication, API CORS, live persistence, browser zoom or touch behavior.
