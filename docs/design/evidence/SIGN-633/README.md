# SIGN-633 Role information render evidence — 2026-12-15

## Candidate and references

The rendered code candidate is `b96f3e469eae250be378af298bdeb41ec34b2fb2`, pushed to PR [#272](https://github.com/signapse-group/signapse-ui/pull/272) targeting `dev`. It contains the `pb-0` adjustment on the Role information card found during comparison; the card footer now supplies the intended bottom spacing without an extra outer Card pad.

The approved references are [SIGN-70 attachment 10273, `role-detail-desktop-v2.png`](https://signapse-group.atlassian.net/browse/SIGN-70?focusedAttachmentId=10273) and [attachment 10275, `role-detail-mobile-v2.png`](https://signapse-group.atlassian.net/browse/SIGN-70?focusedAttachmentId=10275). The fixture renders the actual `RoleDetailPage`, `RoleInformation` and `RolePermissions` components, compiled repository CSS, and bundled Geist/Geist Mono fonts with synthetic data. The fixture shell is static framing; no API, authentication or live UI calls are made. It represents a CUSTOM role and a caller with `role:read` and `role:update` so the editor and Permissions context are visible together.

## Comparison

- Role information is above Permissions. The detail page constrains and centers both sections in the same 672 px column on wide screens; the role key stays read-only.
- At mobile width the form and Permissions remain in one column. The content fits the viewport without horizontal page overflow. The VI capture shows translated fields and actions without mojibake.
- The 767/768 px and 1439/1440 px pairs show continuous content sizing while the fixture shell changes from mobile, to collapsed sidebar, to expanded sidebar at the shared responsive breakpoints.
- Component tests cover the keyboard tab order and visible input focus. The screenshot fixture is static and does not claim browser interaction coverage.
- The specified layout relationships hold in the final capture. Small vertical gaps follow the existing `RoleDetailPage` composition; the corrected footer has no extra outer-card padding.

## Captures

All captures use the dark theme and editable CUSTOM role state. Sidebar mode follows the Responsive Contract. The fixture hides the platform scrollbar to match the overlay scrollbar in the approved reference; it does not alter the candidate components.

| Viewport | Locale | Sidebar mode | Render |
| --- | --- | --- | --- |
| 1520×1024 | EN | Expanded | [Wide detail](rendered/role-detail-en-wide-1520x1024.png) |
| 1024×768 | EN | Collapsed | [Compact detail](rendered/role-detail-en-compact-1024x768.png) |
| 390×1126 | EN | Mobile, closed | [Mobile detail](rendered/role-detail-en-mobile-390x1126.png) |
| 390×1126 | VI | Mobile, closed | [Mobile detail in Vietnamese](rendered/role-detail-vi-mobile-390x1126.png) |
| 767×900 | EN | Mobile, closed | [767 px boundary](rendered/role-detail-en-767x900.png) |
| 768×900 | EN | Collapsed | [768 px boundary](rendered/role-detail-en-768x900.png) |
| 1439×1024 | EN | Collapsed | [1439 px boundary](rendered/role-detail-en-1439x1024.png) |
| 1440×1024 | EN | Expanded | [1440 px boundary](rendered/role-detail-en-1440x1024.png) |

The screenshots were generated from the code tree at `b96f3e46` using `/opt/apps/symphony/runtime/render-fe-fixture`. The following evidence commit adds only this README and the PNGs; it does not change the rendered application code.

## API contract and local checks

Fetched without cache from [dev OpenAPI](https://dev-api.signapse.cloud/v3/api-docs) at `2026-12-15T09:54:43.612084Z`: producer revision `2293cc4f2feb2e06800a424061c7e7b286354814`, SHA-256 `47f6b11e6424cf6396f9cc8e759f11c96ad4514fd5daa65819bf333c6f37391a`. `GET /roles` and `GET /roles/{roleKey}` return `RoleResponse.roleType` as a required `SYSTEM | CUSTOM` enum. `PUT /roles/{roleKey}` (`updateRoleInformation`) requires `{ name, description }`; `description: null` removes the description. The operation publishes localized validation/duplicate/system-role errors and leaves saved information unchanged on rejection.

On code candidate `b96f3e46`:

- Focused Vitest: 6 files, 70 tests passed.
- ESLint on changed TypeScript files passed.
- `pnpm typecheck` passed.
- `pnpm test:contract` passed for 101 operations.
- `git diff --check` passed.

The focused component coverage includes read/update permission gates, SYSTEM/CUSTOM/missing/unknown role types, blank/too-long/duplicate/same names, description deletion, error/success handling, title refresh and separation from unsaved Permissions state. Live UI/API acceptance remains with QA.
