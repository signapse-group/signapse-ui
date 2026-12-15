# SIGN-316 Notes render evidence

The boundary captures were rendered on 2026-12-15 from the Notes code at candidate revision `e5e4ca67ba1f906ac48af171b668c96df3822a32`, based on current `origin/dev` `ad6ec53c07e6967a5b81747bc7801b1101a2ccd0`. This evidence-only commit adds the captures and comparison; it does not change the rendered UI.

The source references are the live SIGN-40 Jira attachments: 10427 (`EoB3Z.png`, draft), 10428 (`eh5uV.png`, list/editor), 10429 (`t9OZUI.png`, Delete menu), and 10430 (`ev1pX.png`, mobile list/editor). I downloaded and inspected each attachment before comparing.

| File                              | Design source | State and viewport                                                                                     |
| --------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------ |
| `draft-wide-followup.png`         | 10427         | New-note draft above saved notes, 1520×1024                                                            |
| `list-editor-wide-followup.png`   | 10428         | Selected untitled note beside the list, 1520×1024                                                      |
| `list-editor-mobile-followup.png` | 10430         | List above the selected editor, 390×844                                                                |
| `delete-menu-wide.png`            | 10429         | Saved-note Delete menu, 1520×1024; captured at `255d7d4`, and the Delete menu composition is unchanged |
| `draft-767.png`                   | 10427, 10430  | Empty draft with saved-note list above the editor, 767×844                                             |
| `selected-767.png`                | 10428, 10430  | Selected note with list above the editor, 767×844                                                      |
| `draft-768.png`                   | 10427, 10428  | Empty draft with list beside the editor, 768×844                                                       |
| `selected-768.png`                | 10428         | Selected note with list beside the editor, 768×844                                                     |

The 767px captures keep the list above the editor and wrap the toolbar into two rows. At 768px, the list moves beside the editor, the desktop “New note” label appears, and the toolbar wraps inside the available editor width. The draft remains blank and the selected state remains visible in the corresponding capture on either side of the breakpoint. None of the four boundary captures shows horizontal page overflow; the selected content uses vertical scrolling. The responsive change is CSS-driven: the Notes component has no viewport listener or breakpoint-specific remount that resets draft or selection state.

The boundary renders use the actual `PersonalNotesQuickSheet`, Plate editor, shared UI wrappers, and compiled app CSS/fonts. They use a synthetic dashboard shell, English fixture notes, permissions, Clerk state, and API actions. Each render starts at its requested viewport; the offline renderer does not exercise a live resize, browser zoom, touch, Clerk authentication, CORS, or live persistence. QA should confirm resize/zoom and touch behavior with the approved dashboard origin, then exercise direct create/read with a real Clerk session, a 5 MiB image, two 3 MiB images, 401/403, draft retention, and owner isolation.
