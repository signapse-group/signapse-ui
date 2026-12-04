# Dashboard ready-state renders

Candidate UI source: [`88172202133b12ce2205ea2ca55f615d283c96fc`](https://github.com/signapse-group/signapse-ui/commit/88172202133b12ce2205ea2ca55f615d283c96fc).

Design reference: [SIGN-21](https://signapse-group.atlassian.net/browse/SIGN-21) selects Clerk's default Sign Up UI and the existing Signapse dashboard and responsive patterns for the protected states. SIGN-21 has no attached design PNG. These captures show the existing Dashboard composition with one visible page identity in the app breadcrumb and a localized screen-reader heading in the route.

The actual `/{lang}/dashboard` route was rendered locally in P0 fixture mode. The local fixture returned a valid profile, current workspace, and permissions for representative dashboard content. P0 mode bypasses Clerk and the `/me` entry classifier; the entry classifier and state behavior are covered by the focused Vitest tests. No live API or registration was used.

Each capture uses the light theme and the responsive contract frame. Mobile and compact use a collapsed sidebar; wide uses an expanded sidebar. The browser confirmed the localized `<h1>` received focus, no page-level horizontal overflow, no remaining skeletons, and no page errors after the dashboard settled.

## Vietnamese

- Mobile, 390×844: [render](./dashboard-vi-mobile-390x844-light.png)
- Compact, 1024×768: [render](./dashboard-vi-compact-1024x768-light.png)
- Wide, 1520×1024: [render](./dashboard-vi-wide-1520x1024-light.png)

## English

- Mobile, 390×844: [render](./dashboard-en-mobile-390x844-light.png)
- Compact, 1024×768: [render](./dashboard-en-compact-1024x768-light.png)
- Wide, 1520×1024: [render](./dashboard-en-wide-1520x1024-light.png)

These renders do not verify Clerk's invite-free configuration, the real email-verification flow, native browser zoom, or screen-reader output. QA owns those browser and live-flow checks; Clerk development sign-up remains restricted until its owner enables invite-free sign-up, as recorded in [Jira comment 12208](https://signapse-group.atlassian.net/browse/SIGN-361?focusedCommentId=12208).
