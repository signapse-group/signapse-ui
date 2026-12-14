# SIGN-374 Users list render

- Approved reference: SIGN-23 attachment 10444, `c6OANc.png` (mobile Users list).
- Candidate: [`users-mobile-390x844-dark-en.png`](users-mobile-390x844-dark-en.png).
- Render: 390×844 CSS px, 100% browser zoom, English, dark theme, mobile navigation closed.
- Actor: `user:view` plus `workspace:read` for the app shell. No row actions appear.
- Data: two synthetic local records. A GET-only local proxy supplied `/users` and `/users/role-options`; all other requests used the P0 fixture. No dev API or live feature was accessed.

The candidate keeps the reference's full-width search, role/status selectors on one row, and identity cards. It includes role, active state and phone for read-only inspection. It omits workspace and write actions as required by SIGN-374. Search copy also covers phone lookup.

Responsive probes at 767px and 768px found the selectors on one row and no document horizontal overflow. This render does not establish API authorization, live integration, 360px behavior, native 200% zoom or QA acceptance; those remain for the QA/owner pass.
