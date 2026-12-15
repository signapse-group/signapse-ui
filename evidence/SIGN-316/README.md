# SIGN-316 Notes render evidence

Rendered on 2026-12-15 with the offline FE fixture renderer from candidate HEAD `a9839ed` plus this PR’s visible “New note” label change, based on `f4045e4`. The final rebase to `41911df` changed unrelated SIGN-851 files and calendar translations; the affected Notes component and styles are unchanged. Captures use the candidate Notes component, built CSS, and local Geist fonts. The fixture uses a dark dashboard shell and synthetic English notes, permissions, Clerk state, and API actions.

| File | Design source | State and viewport |
| --- | --- | --- |
| `draft-wide-followup.png` | SIGN-40 attachment 10427 (`EoB3.png`) | New-note draft above saved notes, 1520×1024 |
| `list-editor-wide-followup.png` | SIGN-40 attachment 10428 (`eh5uV.png`) | Selected legacy untitled note beside the list, 1520×1024 |
| `list-editor-mobile-followup.png` | SIGN-40 attachment 10430 (`ev1pX.png`) | List above the selected note editor, 390×844 |
| `delete-menu-wide.png` | SIGN-40 attachment 10429 (`t9OZUI.png`) | Delete row menu, 1520×1024; captured at `255d7d4` |

The current captures show the visibly labeled “New note” action on desktop, the readable fallback for an untitled note, the list beside the editor on desktop, and the list above the editor on mobile. The toolbar wraps on mobile. The Delete menu capture predates the visible “New note” label change; the shared list row and Delete menu code have not changed since `255d7d4`, so that image remains representative of the integrated Delete state.

The earlier `draft-wide.png`, `list-editor-wide.png`, and `list-editor-mobile.png` files are retained as historical captures from `255d7d4`; they predate the visible desktop label. Use the follow-up files above for current draft, list/editor, and mobile review.

The actual `PersonalNotesQuickSheet`, Plate editor, shared wrappers, and styles are rendered. This offline fixture does not verify Clerk authentication, the direct API request, CORS, live persistence, browser zoom, or touch behavior. Those require QA against the approved dashboard origin.
