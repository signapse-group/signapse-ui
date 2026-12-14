# SIGN-374 Users list render

- Approved reference: SIGN-23 attachment 10444, `c6OANc.png` (mobile Users list).
- Candidate: [`users-mobile-390x844-dark-en.png`](users-mobile-390x844-dark-en.png).
- Render: 390×844 CSS px, 100% browser zoom, English, dark theme, mobile navigation closed.
- Actor: `user:view` plus `workspace:read` for the app shell; no write permissions. No row actions appear.
- Data: two synthetic records from a local GET-only proxy for `/users` and `/users/role-options`; `/me` and `/me/workspaces` used the P0 fixture. No dev feature API was accessed.
- The `/users` response includes `number=0`, `size=10`, `numberOfElements=2`, `totalElements=2`, and `totalPages=1`. The footer shows “Showing 1-2 of 2 results”, a 10-row selector, and page 1 with previous/next disabled at the boundary.

The candidate keeps the reference's full-width search, role/status selectors on one row, and identity cards. It includes name, email, role, active state, and phone for read-only inspection. It omits the workspace column and row actions as required by SIGN-374. Search copy also covers phone lookup.

At 390px, 767px, and 768px, the selectors remain on one row with no document horizontal overflow. This render does not establish API authorization, live integration, 360px behavior, native 200% zoom, or QA acceptance; those remain for the QA/owner pass.
