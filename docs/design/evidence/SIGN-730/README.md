# SIGN-730 design evidence

The implementation uses the three approved v1 PNGs on [SIGN-728](https://signapse-group.atlassian.net/browse/SIGN-728): 10330 `signal-engine-ai-settings.png`, 10331 `signal-engine-prompt-list.png`, and 10332 `signal-engine-prompt-editor.png`. They were downloaded and opened on 2026-11-30. Their sample identifiers and prompt text are illustrative; the implementation uses the producer's `SIGNAL_ENGINE_ASSESSMENT` and `requiredVariables` response.

The task page retains the grouped row, connection/model selectors, default-token help, prompt link and row Save. The prompt list retains search, lifecycle warning, workflow and audit columns, and editor link. The editor retains the warning, seed-derived placeholders, content field, counter and Save hotfix. Its Engine textarea uses the reference's compact initial height and remains resizable. The product uses the existing dashboard shell, localized copy and shared controls; fixture data and pagination differ from the illustrative PNGs.

These captures use the local P0 fixture, English, 100% zoom and the candidate containing this evidence. The Engine has a synthetic saved connection/model; the dark task captures show an unsaved token draft and the dark editor captures show an unsaved prompt draft. No live feature API was called.

| Surface       | Wide 1520×1024               | Compact 1024×768                | Mobile 390×844                 | Wide light                     |
| ------------- | ---------------------------- | ------------------------------- | ------------------------------ | ------------------------------ |
| Task row      | [Dark](task-wide-dark.png)   | [Dark](task-compact-dark.png)   | [Dark](task-mobile-dark.png)   | [Light](task-wide-light.png)   |
| Prompt search | [Dark](list-wide-dark.png)   | [Dark](list-compact-dark.png)   | [Dark](list-mobile-dark.png)   | [Light](list-wide-light.png)   |
| Prompt editor | [Dark](editor-wide-dark.png) | [Dark](editor-compact-dark.png) | [Dark](editor-mobile-dark.png) | [Light](editor-wide-light.png) |

The Wide captures have the sidebar expanded. Compact follows the same session after resize and retains the expanded sidebar choice; Mobile has it closed. The prompt table scrolls within its surface at Mobile, and the prompt name remains an editor link. [Invalid token](task-invalid-mobile-dark.png), [missing variable](editor-invalid-mobile-dark.png), [task read denied](task-denied-mobile-dark.png) and [prompt read denied](prompt-denied-mobile-dark.png) show affected Mobile states.

The local render check measured no page-level horizontal overflow at 390, 767, 768, 1024, 1439, 1440 and 1520 CSS px for all three surfaces. The task token and prompt drafts survived the Wide → Compact → Mobile and boundary-width changes. The denied fixture recorded no protected task or prompt read.

The review follow-up was checked against the same three PNGs using the local fixture. At 390×844, light theme, sidebar closed, [incomplete numeric input](token-incomplete-mobile-light.png) shows the error and last confirmed token value; [a 10,001-code-point prompt](prompt-unicode-limit-mobile-light.png) shows the counter and error. Chromium retained both drafts with no page-level horizontal overflow at 390, 767, 768, 1024, 1439, 1440 and 1520 CSS px. The incomplete `1e` sent no token update and kept 4,096; clearing it restored the 8,192 default. A 10,000-code-point prompt containing supplementary characters saved and reopened, while 10,001 was rejected. These observations use synthetic data at 100% zoom; they do not replace QA's real zoom, assistive-technology or live feature checks.

An earlier run exposed a draft lost before resize: input could be entered before React hydrated the controlled textarea, then hydration restored the server value. A local replay delaying JavaScript reproduced that loss in three attempts. The editor and Save are now unavailable until hydration completes; the replay confirmed the guard and retained a post-hydration draft through resize in three attempts. The field is also disabled during Save so a successful request cannot discard newer edits.

Visual comparison does not measure contrast or establish browser-zoom and assistive-technology conformance. QA owns the delivered build's live feature checks, true 360px and 200% browser zoom, keyboard/tap flow, focus, overflow and permission combinations under SIGN-732. The local synthetic fixture does not prove backend persistence or authorization in dev.
