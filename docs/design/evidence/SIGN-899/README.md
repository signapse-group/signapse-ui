# SIGN-899 visual evidence

## Reference and candidate

- Design: [SIGN-45 — Daily agenda v2](https://signapse-group.atlassian.net/browse/SIGN-45), accepted PNG attachment IDs 10459 (wide dark), 10460 (compact), 10461 (mobile), 10462 (mobile filters open), and 10463 (wide light).
- Candidate implementation revision: [`8b6f286833351d0d55cb2a5f5fc1f8e1d739b43d`](https://github.com/signapse-group/signapse-ui/commit/8b6f286833351d0d55cb2a5f5fc1f8e1d739b43d).
- Capture: local Chromium 160.0.8195.19, English UI, 100% zoom, device scale factor 1, light/dark color scheme emulated, fixture clock fixed to 2026-12-15 07:29 UTC+07:00.
- Data: six synthetic calendar entries with available and pending states. A temporary local preview route rendered the candidate list inside the application shell; it was removed after capture. No live API or production data was used.

## Viewport matrix

Each pair shows the same fixture in light and dark themes. Heights match the captured viewport.

| Width × height | Layout | Light | Dark |
| --- | --- | --- | --- |
| 360 × 800 | Mobile cards | [PNG](list-360-light.png) | [PNG](list-360-dark.png) |
| 390 × 844 | Mobile cards | [PNG](list-390-light.png) | [PNG](list-390-dark.png) |
| 767 × 900 | Mobile cards, below breakpoint | [PNG](list-767-light.png) | [PNG](list-767-dark.png) |
| 768 × 900 | Compact table, at breakpoint | [PNG](list-768-light.png) | [PNG](list-768-dark.png) |
| 820 × 900 | Compact table | [PNG](list-820-light.png) | [PNG](list-820-dark.png) |
| 1024 × 900 | Compact table | [PNG](list-1024-light.png) | [PNG](list-1024-dark.png) |
| 1439 × 900 | Compact table, before wide breakpoint | [PNG](list-1439-light.png) | [PNG](list-1439-dark.png) |
| 1440 × 1024 | Wide table, at breakpoint | [PNG](list-1440-light.png) | [PNG](list-1440-dark.png) |
| 1520 × 1024 | Wide table | [PNG](list-1520-light.png) | [PNG](list-1520-dark.png) |

The 390px filters panel is open with Currency = USD and Impact = HIGH in both themes: [light](filters-open-390-light.png), [dark](filters-open-390-dark.png).

## Review notes

- Inspected the date/week controls, toolbar reflow, current-time line, next-release countdown, grouped mobile cards, compact and wide tables, status/impact badges, detail actions, and both themes across the matrix.
- Checked the 767/768px and 1439/1440px breakpoint pairs. The layout switches from cards to the compact table at 768px and adds the wide Impact column at 1440px. The sidebar is closed on mobile, collapsed from 768px through 1439px, and expanded at 1440px and above.
- Mobile filters remain visible in the open-panel captures with active filter values and a clear action. The list capture at 390px shows the closed panel.
- These are local fixture renders, not browser QA on the Preview deployment. Live API behavior, the real permission matrix, Vietnamese rendering, 200% zoom, and return-from-detail browser flow still require QA/review on Preview.

## Local verification

- `pnpm test --reporter=dot`: 159 files and 1,753 tests passed.
- Focused Economic Calendar tests: 3 files and 19 tests passed.
- `pnpm typecheck`, `pnpm build`, `pnpm test:contract`, and architecture/deploy checks passed.
- `pnpm lint` passed with 10 existing warnings in unrelated files; no warnings or errors were reported for the changed files.
- Dev OpenAPI contract checked against the existing Economic Calendar list operation; no API changes were needed.

CI and Preview deployment checks are linked from the pull request after it is opened. The dev deployment and live-version verification remain with the In Review delivery phase.
