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

## Current mobile follow-up

The following 390×844 captures were rendered on 2026-12-15 from code candidate `37db8081` on current `origin/dev` `72b8995f4a808fe5aa7923074f997e923a972097`, against SIGN-40 design references 10427 and 10430:

| File                              | State                                                        |
| --------------------------------- | ------------------------------------------------------------ |
| `mobile-390-draft-37db808.png`    | Empty new-note draft with saved-note list above the editor   |
| `mobile-390-selected-37db808.png` | Selected untitled note with saved-note list above the editor |

The draft is blank, the saved notes remain above the editor, the editor content begins at a 16px gutter, and neither capture shows horizontal page overflow. The selected note content scrolls vertically. Both captures use the actual `PersonalNotesQuickSheet`, Plate editor, shared UI wrappers, and compiled app CSS/fonts. The temporary fixture supplies a synthetic dashboard, English notes, permissions, Clerk state, and API actions; it uses a compact toolbar fixture with the same mobile two-row arrangement. These renders do not exercise live resize, zoom, touch, Clerk authentication, CORS, or persistence. QA should confirm those behaviors and direct create/read with a real Clerk session on the approved dashboard origin.

## Create-only readback state

Rendered on 2026-12-15 from code candidate `aead162ee297e5823d715f3d5b5ac913242d6801`, against the SIGN-40 selected-note references 10428 (desktop) and 10430 (mobile). The fixture grants `personal-note:read` and `personal-note:create`, but not `personal-note:update`.

| File                                                     | Theme, state, viewport, sidebar                                                | Observation                                                                                                     |
| -------------------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| [selected-readonly-1520.png](selected-readonly-1520.png) | Dark; selected saved note; create/read only; 1520×1024; expanded desktop shell | List and note remain side by side; body is readable; edit toolbar and Save control are absent.                  |
| [selected-readonly-390.png](selected-readonly-390.png)   | Dark; selected saved note; create/read only; 390×844; mobile shell             | List remains above the note; body is readable and scrolls vertically; edit toolbar and Save control are absent. |

The render uses the actual `PersonalNotesQuickSheet`, Plate editor, shared UI wrappers and compiled app CSS/fonts, with synthetic notes, Clerk state and API actions. A compact toolbar fixture retains the production read-only guard. It does not exercise live resize, zoom, touch, Clerk authentication, CORS or persistence; those browser and API checks remain with QA on an approved origin.
