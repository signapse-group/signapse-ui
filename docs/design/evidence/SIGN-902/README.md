# SIGN-902 password-visibility comparison

## Reference and candidate

The approved reference is [SIGN-751 attachment 10346](https://signapse-group.atlassian.net/browse/SIGN-751), `SIGN-751-change-password-desktop.png`, captured in dark theme at 1520×1024. The UI candidate is `3fd908de18679025230e6e043c51ce4dbc442c25`.

The candidate keeps the centered dialog, title and description, three-field order, and footer actions. Each eye control sits at the inline end of its own field. The default renders show synthetic values masked in all three fields. At 375px, the empty-field render shows placeholders clear of the eye controls; the footer actions stack and the dialog stays within the viewport. The mismatch render keeps the confirmation error beside its field and readable.

| State                                | Viewport         | Candidate render                               |
| ------------------------------------ | ---------------- | ---------------------------------------------- |
| Open, all values masked              | Desktop 1536×639 | [PNG](password-default-desktop-1536x639.png)   |
| Open, all values masked              | Tablet 768×1024  | [PNG](password-default-tablet-768x1024.png)    |
| Open, all values masked              | Mobile 375×812   | [PNG](password-default-mobile-375x812.png)     |
| Open, empty fields with placeholders | Mobile 375×812   | [PNG](password-placeholder-mobile-375x812.png) |
| Confirmation mismatch                | Mobile 375×812   | [PNG](password-mismatch-mobile-375x812.png)    |

## Capture details and limits

Captures use `/opt/apps/symphony/runtime/render-fe-fixture` with Chromium Headless, 100% CSS zoom, device scale 1, dark theme and English copy. The `AccountProfileForm` and `ChangePasswordDialog` are rendered from the candidate source with the compiled application CSS and Geist fonts. The surrounding dashboard shell is static fixture markup, with synthetic profile and password values; Clerk and API actions are mocked. The fixture hides the sidebar at tablet and mobile widths.

These renders verify composition, field order, masked appearance, control placement, wrapping and validation-error visibility. They do not simulate a real pointer, touch, keyboard, screen reader or browser zoom. QA retains those interaction and delivered-dev checks from the PR handoff.
