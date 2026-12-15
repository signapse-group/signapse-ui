# SIGN-835 SMTP delete comparison

## Accepted reference and candidate

The approved reference is `smtp.png` (attachment 10440) on [SIGN-567](https://signapse-group.atlassian.net/browse/SIGN-567): configured/off, dark theme, sidebar open, 1520×1024. The candidate keeps the Email Delivery form, delivery and sender sections, action row, and destructive Delete section in the same reading order. The delivery card also shows configured state, saved-password status, and version for the existing safe-read and concurrency contract. Delete remains active while Off; while On, it is disabled and the localized instruction to turn delivery off appears beside it.

The render uses the `SmtpConfigurationForm` from this candidate branch, the current global styles, and synthetic SMTP values. The surrounding dashboard shell is static fixture markup. The exact candidate revision is the PR head for SIGN-835; its SHA and checks are recorded in the PR.

## Rendered comparisons

| Capture                                                                                | State and viewport                                                    | Result                                                                                                                                                                 |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Wide configured/off](rendered/smtp-configured-off-dark-wide-1520x1024.png)            | Dark, English, 1520×1024 CSS px, sidebar open                         | Matches the approved two-column composition. The Delete section remains at the bottom with the destructive control aligned to its description. No horizontal overflow. |
| [Compact configured/off](rendered/smtp-configured-off-dark-compact-full-1024x1600.png) | Dark, English, 1024 CSS px wide, full-form capture, sidebar collapsed | Main content stacks to one column; the Delete description wraps while the control stays accessible in the same section. No horizontal overflow.                        |
| [Mobile configured/on](rendered/smtp-enabled-on-dark-mobile-full-390x2048.png)         | Dark, Vietnamese, 390 CSS px wide, full-form capture, sidebar closed  | The off-first instruction wraps above the disabled Delete control. The form remains a single column with no horizontal overflow.                                       |

Captures use 100% CSS zoom and device scale factor 1 with `/opt/apps/symphony/runtime/render-fe-fixture`. The longer compact and mobile heights expose the full form and its Delete section in one image; they are full-form captures, not standard device heights.

## Limits and QA handoff

These renders verify component composition and responsive wrapping only. The shell is synthetic, values are synthetic, and the fixture does not call the live API. Component/action tests cover confirmation, Cancel/Escape, focus restoration, permission gates, failure retention, and stale identity/version recovery. QA/coordinator still own browser-based keyboard, zoom, and delivered-dev acceptance.
