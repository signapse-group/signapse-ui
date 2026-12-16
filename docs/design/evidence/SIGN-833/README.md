# SIGN-833 SMTP conflict comparison

## Accepted reference and candidate

The accepted form reference is attachment `smtp.png` (10440) on [SIGN-567](https://signapse-group.atlassian.net/browse/SIGN-567), captured at 1520×1024 in dark mode with an existing configuration switched off. The candidate implementation is commit [`edafb3c99811c152ae9e82b68f015a65392a2fdf`](https://github.com/signapse-group/signapse-ui/commit/edafb3c99811c152ae9e82b68f015a65392a2fdf) on `codex/SIGN-833-smtp-update`.

The candidate keeps the reference's two-column arrangement, field order, delivery status card, sender identity card, and save row. The required conflict state adds a summary above the existing form: it shows the latest saved public values and password configured status while the editable draft stays in the form below. It does not display a configuration identifier, password, or ciphertext. The added summary uses the shared card, border, and text tokens; it reflows from four columns to three and then two on narrower layouts.

The producer contract used for this candidate is the live [development OpenAPI](https://dev-api.signapse.cloud/v3/api-docs), fetched 2026-12-15 13:39:57 UTC at `x-build-revision` `2c5abb2c62931dc75617436124c9960e38a8509c`. Configured responses include `configurationId` and `version`; unconfigured responses return both as null. Create omits both values; update, enable, disable, and delete send both. The API requires a new non-empty password when the trimmed host or username changes. The response exposes only whether a password is configured.

## Rendered comparisons

All captures show the post-conflict state with synthetic values: the canonical configuration uses `smtp.current.example.net`, while the draft below retains `smtp.draft.example.net` and its unsaved password.

- [English wide, 1520×1024](rendered/smtp-conflict-en-wide-1520x1024.png)
- [English compact, 1024×768](rendered/smtp-conflict-en-compact-1024x768.png)
- [English mobile, 390×844](rendered/smtp-conflict-en-mobile-390x844.png)
- [Vietnamese mobile, 390×844](rendered/smtp-conflict-vi-mobile-390x844.png)
- [Vietnamese mobile, full form at 390×1360](rendered/smtp-conflict-vi-mobile-full-390x1360.png)

The compact and mobile renders keep the summary and editor within the viewport width; long host and username values wrap. The mobile full-page image shows the lower delivery and sender controls and the save row, which continue below the initial 844-pixel viewport.

## Capture limits and QA handoff

The screenshots were rendered with `/opt/apps/symphony/runtime/render-fe-fixture` from the candidate form markup and compiled styles in a static dashboard shell. The component is the candidate implementation; the shell and API values are synthetic fixture content. These captures confirm composition and responsive wrapping only. They do not establish live browser behavior, keyboard/focus behavior, permission enforcement, or integration against the running development service. Focused action and component tests cover draft retention, replacement identity on retry, create/update/read-only permissions, first-invalid-field focus after keyboard submission, and validation; QA/coordinator still owns manual acceptance against the delivered dev revision.
