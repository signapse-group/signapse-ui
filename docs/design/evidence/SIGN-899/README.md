# SIGN-899 visual evidence

## Reference and candidate

- Design: [SIGN-45 — Daily agenda v2](https://signapse-group.atlassian.net/browse/SIGN-45), accepted PNG attachment IDs 10459 (wide dark), 10460 (compact), 10461 (mobile), 10462 (mobile filters open), and 10463 (wide light).
- Candidate implementation revision: [9138653720bcbc916e6cd25ce77f2ce4532a95f6](https://github.com/signapse-group/signapse-ui/commit/9138653720bcbc916e6cd25ce77f2ce4532a95f6).
- Browser: local Chromium 151.0.7922.34, English UI, 100% zoom, device scale factor 1, light/dark color scheme emulated. The list matrix uses the fixed clock 2026-12-15 07:29 UTC+07:00. The 390px filter-open pair was rerendered from the candidate at 390×1051 CSS px with the same clock.
- Data: synthetic only. A temporary local preview route rendered the actual list component with shared app header/sidebar components. It was removed after capture. The filter-open render starts with six entries, applies `currencyCode=USD&impact=HIGH`, shows an event count of 2, and includes exactly those two matching entries. Sync is visible under the preview's synthetic permission context. No live API, user data, or production data was used.
- The remaining viewport matrix was captured at revision `8b6f286833351d0d55cb2a5f5fc1f8e1d739b43d`. That static 07:29 state remains applicable to revision 9138653; the follow-up changes only minute-boundary scheduling and the marker's exact-time comparison.

## Viewport matrix

Each pair shows the same fixture in light and dark themes. Heights match the captured viewport.

| Width × height | Layout                                | Light                      | Dark                      |
| -------------- | ------------------------------------- | -------------------------- | ------------------------- |
| 360 × 800      | Mobile cards                          | [PNG](list-360-light.png)  | [PNG](list-360-dark.png)  |
| 390 × 844      | Mobile cards                          | [PNG](list-390-light.png)  | [PNG](list-390-dark.png)  |
| 767 × 900      | Mobile cards, below breakpoint        | [PNG](list-767-light.png)  | [PNG](list-767-dark.png)  |
| 768 × 900      | Compact table, at breakpoint          | [PNG](list-768-light.png)  | [PNG](list-768-dark.png)  |
| 820 × 900      | Compact table                         | [PNG](list-820-light.png)  | [PNG](list-820-dark.png)  |
| 1024 × 900     | Compact table                         | [PNG](list-1024-light.png) | [PNG](list-1024-dark.png) |
| 1439 × 900     | Compact table, before wide breakpoint | [PNG](list-1439-light.png) | [PNG](list-1439-dark.png) |
| 1440 × 1024    | Wide table, at breakpoint             | [PNG](list-1440-light.png) | [PNG](list-1440-dark.png) |
| 1520 × 1024    | Wide table                            | [PNG](list-1520-light.png) | [PNG](list-1520-dark.png) |

The 390×1051 filter panel is open with Currency = USD and Impact = HIGH in both themes. The event count and visible entries are limited to those two matching releases: [light](filters-open-390-light.png), [dark](filters-open-390-dark.png).

## Review notes

- Inspected the date/week controls, toolbar reflow, current-time line, next-release countdown, grouped mobile cards, compact and wide tables, status/impact badges, detail actions, and both themes across the viewport matrix.
- Checked the 767/768px and 1439/1440px breakpoint pairs. The layout switches from cards to the compact table at 768px and adds the wide Impact column at 1440px. The sidebar is closed on mobile, collapsed from 768px through 1439px, and expanded at 1440px and above.
- The filter-open pair shows the selected filters, Clear filters action, Sync control, a count of two events, and both matching cards at 390px.
- These are local synthetic renders, not browser QA on the Preview deployment. Live API behavior, the real permission matrix, Vietnamese rendering, 200% zoom, keyboard and touch operation, and return-from-detail browser flow remain with QA/review.

## API contract

- Source: [dev OpenAPI](https://dev-api.signapse.cloud/v3/api-docs), fetched 2026-12-15 01:54:44 UTC; producer `x-build-revision`: `2970f6ed299f2de0999fe056a18db51c1f01a407`.
- `GET /economic-calendar` publishes `q`, `currencyCode`, `impact` (`LOW`, `MEDIUM`, `HIGH`), inclusive `scheduledFrom`, exclusive `scheduledBefore`, zero-based `page`, `size` (maximum 2000), and `sort` by `scheduledAt` ascending or descending. Published response codes include 200, 400, 401, 403, 409, 500, and 503.
- The producer build revision changed from `88765149b13f2fccfa789ac3f3841df30b742477` to `2970f6ed299f2de0999fe056a18db51c1f01a407` between the two dev fetches. The published Economic Calendar list operation and its parameters were unchanged. The candidate keeps the existing API operation and query mapping; no producer or API changes were made.
- Re-fetched the same URL on 2026-12-15 at 02:25:47 UTC: HTTP 200, `info.version=v0`; this response omitted the `x-build-revision` header. The latest producer Git revision is therefore unverified; the earlier `2970f6ed...` value is not assumed to identify this fetch. A normalized comparison found `GET /economic-calendar` unchanged from the 01:54:44 UTC fetch.

## Focus restoration follow-up

- Implemented in commit `d3100db90bbf1903dc09068700cf7505f21fdbcc`. It records the event and trigger kind, keeps the exact trigger when rendered, and otherwise focuses a rendered trigger for the same event. It does not change the visible layout, so the render matrix above remains valid for composition, theme, state and viewport comparisons.
- Focused Vitest after the change: 3 files, 22 tests passed. The list tests cover returning from detail after resizing mobile-to-compact (`390→768px`) and compact-to-mobile (`1024→767px`), preserving query and scroll while restoring focus to the visible link.
- `pnpm typecheck`, `pnpm build`, `pnpm test:contract` and full `pnpm lint` passed. Lint reported 10 pre-existing warnings in unrelated files; after the final test-helper typing cleanup, targeted ESLint on both changed files passed without warnings or errors.

## Local verification

- Focused Vitest: 3 files, 22 tests passed, including the controlled-clock transition from 09:59:30 to 10:00 UTC+07:00, the no-upcoming-events state after the day's last release, and the resize return-focus cases above.
- `pnpm test:contract`: passed, fixture consistency for 101 operations.
- `pnpm lint`: passed with 10 existing warnings in unrelated files; no warnings or errors in changed files.
- `pnpm typecheck`: passed.
- `pnpm build`: passed.
- The full suite passed at the prior candidate (`e942eda`) with 159 files and 1,753 tests; the follow-up candidate reran the three affected Economic Calendar test files.

CI and Vercel Preview checks for the pushed PR head are linked from PR #277. No dev deployment was run in Implement; merge, dev delivery and delivered-revision verification belong to In Review.
