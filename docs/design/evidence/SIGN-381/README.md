# SIGN-381 Users status controls: rendered evidence

Captured on 2026-12-14 from candidate `86a1f56615aab110aa39ed0a4f48d85493dec75b`. The accepted design is in [SIGN-23](https://signapse-group.atlassian.net/browse/SIGN-23): attachment 10441 `y5rFi.png` (desktop) and attachment 10444 `c6OANc.png` (mobile).

The renders use the Vietnamese locale and dark theme. Desktop is 1520×1024 with the sidebar expanded, both Active and Inactive users visible, and Deactivate open on the Active row. Mobile is 390×844 with navigation closed, both states visible, and Activate open on the Inactive card. The captures report no horizontal overflow at either viewport.

- [Desktop render, 1520×1024](users-wide-dark-vi-1520x1024.png)
- [Mobile render, 390×844](users-mobile-dark-vi-390x844.png)

Compared with the approved references, the desktop Status column follows Role and the row action stays with that user; on mobile, the status badge sits beside Role and the action menu stays inside the same card. The source images also show role/status list filters; the current Users view renders search only, so those broader list controls are not represented in this status-control change.

This is local fixture evidence: it renders synthetic `example.test` accounts through a local mock API and dev-auth mode. No live account data or activate/deactivate API was used. QA still owns live success/repeat/failure, permission, last-admin, self-deactivation/access-denied, keyboard/focus, and browser acceptance.
