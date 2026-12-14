# SIGN-381 Users status controls: rendered evidence

Captured on 2026-12-14 from UI code revision `f97a1e859433febcaea3c1e7523ba811f5af24ed`. The accepted samples are [SIGN-23](https://signapse-group.atlassian.net/browse/SIGN-23) attachment 10441 `y5rFi.png` (desktop) and attachment 10444 `c6OANc.png` (mobile).

## Design comparison

- Desktop follows the reference relationship: the Status column follows Role, and the open action belongs to the same user row.
- Mobile places the Active/Inactive badge beside Role and keeps the open action inside the same user card.
- At 767px the card layout is active. At 768px the table layout is active; its horizontal scroll stays inside the table surface so the status and row action remain reachable without page-level overflow.
- At 1439px the sidebar is collapsed; at 1440px it is expanded. The table and row menu remain within the page at both widths.
- In light theme, both status labels remain readable and distinguishable by their text and neutral badge treatment. This visual pass did not measure pixel contrast ratios.

## Captures

All captures use synthetic `example.test` users, the local fixture API and dev-auth fixture mode. They were rendered at 100% device scale. No live user data or activate/deactivate request was used. The sidebar state, status state and open menu are recorded per view.

| Capture                                                       |  Viewport | Theme / locale | Layout and state                                                                                    | Sidebar                  | Page overflow |
| ------------------------------------------------------------- | --------: | -------------- | --------------------------------------------------------------------------------------------------- | ------------------------ | ------------- |
| [Mobile reference frame](users-mobile-dark-vi-390x844.png)    |   390×844 | Dark / VI      | Card; Active and Inactive; Activate menu open on Inactive                                           | Mobile navigation closed | None          |
| [767px breakpoint](users-breakpoint-dark-767x768.png)         |   767×768 | Dark / VI      | Card; Activate menu open on Inactive                                                                | Mobile navigation closed | None          |
| [768px breakpoint](users-breakpoint-dark-768x768.png)         |   768×768 | Dark / VI      | Table; Status after Role; Deactivate menu open on Active; table scrolled to reveal trailing columns | Collapsed                | None          |
| [Compact sidebar boundary](users-compact-dark-1439x1024.png)  | 1439×1024 | Dark / VI      | Table; Active and Inactive; Deactivate menu open                                                    | Collapsed                | None          |
| [Wide sidebar boundary](users-wide-dark-1440x1024.png)        | 1440×1024 | Dark / VI      | Table; Active and Inactive; Deactivate menu open                                                    | Expanded                 | None          |
| [Wide dark reference frame](users-wide-dark-vi-1520x1024.png) | 1520×1024 | Dark / VI      | Table; Active and Inactive; Deactivate menu open                                                    | Expanded                 | None          |
| [Wide light theme](users-wide-light-vi-1520x1024.png)         | 1520×1024 | Light / VI     | Table; Active and Inactive badges visible                                                           | Expanded                 | None          |

The source images also include role/status filters that are outside the status-control change. Browser keyboard/focus checks, live status transitions, permission combinations, last-admin rejection and self-deactivation followed by access refresh remain with QA.
