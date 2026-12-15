# SIGN-899 visual evidence

## Reference and candidate

- Design: [SIGN-45 — Daily agenda v2](https://signapse-group.atlassian.net/browse/SIGN-45), accepted PNG attachment IDs 10459 (wide dark), 10460 (compact), 10461 (mobile), 10462 (mobile filters open), and 10463 (wide light).
- Earlier full app-shell matrix candidate: [9138653720bcbc916e6cd25ce77f2ce4532a95f6](https://github.com/signapse-group/signapse-ui/commit/9138653720bcbc916e6cd25ce77f2ce4532a95f6).
- Current copy and table-semantics fix: [8b5f120f9b70c6005dc4cb27d489857d8ca26ed2](https://github.com/signapse-group/signapse-ui/commit/8b5f120f9b70c6005dc4cb27d489857d8ca26ed2). Current focused renders are listed below. The older full app-shell matrix remains useful for shell geometry and breakpoints; its impact labels and Sync text predate this fix.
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

## Current copy and toolbar renders

These focused screenshots render the actual `EconomicCalendarList` and its shared UI components with the candidate's built CSS and fonts. The fixture uses synthetic events and a fixed clock of 2026-10-01 15:45 UTC+07:00. It omits the application header and sidebar so the changed list, toolbar, table and filter panel are readable. A temporary local test generated self-contained HTML for the captures and was removed after rendering.

| Width × height | Layout        | Light                               | Dark                               |
| -------------- | ------------- | ----------------------------------- | ---------------------------------- |
| 390 × 844      | Mobile cards  | [PNG](followup-list-390-light.png)  | [PNG](followup-list-390-dark.png)  |
| 820 × 900      | Compact table | [PNG](followup-list-820-light.png)  | [PNG](followup-list-820-dark.png)  |
| 1520 × 1024    | Wide table    | [PNG](followup-list-1520-light.png) | [PNG](followup-list-1520-dark.png) |

At 390 × 1051, the filter panel is open with Currency = USD and Impact = High in both themes: [light](followup-filters-open-390-light.png), [dark](followup-filters-open-390-dark.png). The count and visible events are limited to the two matching releases. These renders include the current `Sync` label and title-case `High`, `Medium`, and `Low` labels.

## Date-control review candidate

- UI candidate: [fd5562896a81568d6dcb9ceb3466f1aa72300e6a](https://github.com/signapse-group/signapse-ui/commit/fd5562896a81568d6dcb9ceb3466f1aa72300e6a). This is the exact UI revision used for the captures; the next evidence-only commit records this comparison without changing application code.
- Design references: SIGN-45 attachments 10459 (wide dark), 10460 (compact), 10461 (mobile), 10462 (mobile Filters open), and 10463 (wide light).
- Renderer: managed offline Chromium fixture renderer, 100% CSS zoom and device scale factor 1. The self-contained fixture contains the candidate `EconomicCalendarList`, its shared toolbar/table controls, built CSS and fonts. It omits the application shell and sidebar, so these captures assess the route content and do not recheck sidebar geometry.
- Normal list state: English, 2026-10-01 at 15:45 UTC+07:00, earliest first, 12 synthetic releases, no filters selected, and Sync visible in the synthetic permission context. The open-filter state starts with `currencyCode=USD&impact=HIGH`, shows two matching releases and a count of 2. No live API or user data was used.

| Viewport    | Layout and comparison                                                                                        | Light                             | Dark                             |
| ----------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------- | -------------------------------- |
| 360 × 800   | Mobile cards; toolbar actions wrap without visible horizontal overflow.                                      | [PNG](review-list-360-light.png)  | [PNG](review-list-360-dark.png)  |
| 390 × 844   | Mobile cards; date/week navigation, search, Filters, sort, Sync and grouped release cards remain visible.    | [PNG](review-list-390-light.png)  | [PNG](review-list-390-dark.png)  |
| 767 × 900   | Mobile cards immediately below the layout breakpoint.                                                        | [PNG](review-list-767-light.png)  | [PNG](review-list-767-dark.png)  |
| 768 × 900   | Compact table at the breakpoint; the date and Previous/Next/Today controls remain together.                  | [PNG](review-list-768-light.png)  | [PNG](review-list-768-dark.png)  |
| 820 × 900   | Compact table; toolbar wraps and actions remain visible.                                                     | [PNG](review-list-820-light.png)  | [PNG](review-list-820-dark.png)  |
| 1024 × 900  | Compact table; toolbar controls fit on one row and date controls stay grouped.                               | [PNG](review-list-1024-light.png) | [PNG](review-list-1024-dark.png) |
| 1439 × 900  | Compact table immediately below the wide breakpoint.                                                         | [PNG](review-list-1439-light.png) | [PNG](review-list-1439-dark.png) |
| 1440 × 1024 | Wide table at the breakpoint; Impact column and full event count appear, with date controls grouped at left. | [PNG](review-list-1440-light.png) | [PNG](review-list-1440-dark.png) |
| 1520 × 1024 | Wide table; date controls remain beside the heading, with count, timezone and Jump to now at right.          | [PNG](review-list-1520-light.png) | [PNG](review-list-1520-dark.png) |

The 390 × 1051 open-filter state shows Currency = USD, Impact = High, Clear filters and exactly the two matching releases in both themes: [light](review-filters-open-390-light.png), [dark](review-filters-open-390-dark.png). Across the matrix, the 767/768px cards-to-table transition and 1439/1440px compact-to-wide transition match the accepted responsive groups. The date heading no longer stretches across the desktop row; Previous, Next and Today stay next to it. No page-level horizontal overflow is visible in these captures.

## Review notes

- Inspected the date/week controls, toolbar reflow, current-time line, next-release countdown, grouped mobile cards, compact and wide tables, status/impact badges, detail actions, and both themes across the viewport matrix.
- Checked the 767/768px and 1439/1440px breakpoint pairs. The layout switches from cards to the compact table at 768px and adds the wide Impact column at 1440px. The sidebar is closed on mobile, collapsed from 768px through 1439px, and expanded at 1440px and above.
- The filter-open pair shows the selected filters, Clear filters action, Sync control, a count of two events, and both matching cards at 390px.
- These are local synthetic renders, not browser QA on the Preview deployment. Live API behavior, the real permission matrix, Vietnamese rendering, 200% zoom, keyboard and touch operation, and return-from-detail browser flow remain with QA/review.

## API contract

- Source: [dev OpenAPI](https://dev-api.signapse.cloud/v3/api-docs), refreshed 2026-12-15 05:48:19 UTC; HTTP 200, `info.version=v0`, with no `x-build-revision` response header. The producer revision remains unverified.
- `GET /economic-calendar` publishes `q`, `currencyCode`, `impact` (`LOW`, `MEDIUM`, `HIGH`), inclusive `scheduledFrom`, exclusive `scheduledBefore`, zero-based `page`, `size` (maximum 2000), and `sort` by `scheduledAt` ascending or descending. Published response codes include 200, 400, 401, 403, 409, 500, and 503.
- The refreshed bearer-authenticated operation is unchanged from the 04:11:47 UTC fetch: same query parameters, impact enum, page size limit, sort choices, and response codes. The response did not identify a producer build revision. Earlier fetched revisions `88765149b13f2fccfa789ac3f3841df30b742477` and `2970f6ed299f2de0999fe056a18db51c1f01a407` remain historical observations and are not attributed to this fetch.
- The consumer still maps the selected UTC+07:00 day to inclusive `scheduledFrom` and exclusive `scheduledBefore`, sends the published filter keys, reads through `Page.last`, and checks `economic-calendar:read` before fetching. This UI-only fix leaves the API operation and query mapping unchanged.
- A normalized comparison of the 05:48:19 UTC response found `GET /economic-calendar` unchanged from 04:11:47 UTC. No producer or API changes were made.

## Focus restoration follow-up

- Implemented in commit `d3100db90bbf1903dc09068700cf7505f21fdbcc`. It records the event and trigger kind, keeps the exact trigger when rendered, and otherwise focuses a rendered trigger for the same event. It does not change the visible layout, so the render matrix above remains valid for composition, theme, state and viewport comparisons.
- Focused Vitest after the change: 3 files, 22 tests passed. The list tests cover returning from detail after resizing mobile-to-compact (`390→768px`) and compact-to-mobile (`1024→767px`), preserving query and scroll while restoring focus to the visible link.
- `pnpm typecheck`, `pnpm build`, `pnpm test:contract` and full `pnpm lint` passed. Lint reported 10 pre-existing warnings in unrelated files; after the final test-helper typing cleanup, targeted ESLint on both changed files passed without warnings or errors.

## Local verification

- Focused list component Vitest after the current table-semantics and copy changes: 16 tests passed, including multiple time groups and currencies sharing a time, exact header references for data cells, and title-case English impact labels.
- The earlier focus restoration follow-up passed 3 affected files / 22 tests, including the controlled-clock transition from 09:59:30 to 10:00 UTC+07:00, the no-upcoming-events state after the day's last release, and resize return-focus cases.
- `pnpm test:contract`: passed, fixture consistency for 101 operations.
- `pnpm lint`: passed with 10 existing warnings in unrelated files; no warnings or errors in changed files.
- `pnpm typecheck`: passed.
- `pnpm build`: passed.
- `prettier --check` for changed files and `git diff --check`: passed.
- The full suite passed at the prior candidate (`e942eda`) with 159 files and 1,753 tests; the follow-up candidate reran the three affected Economic Calendar test files.

### Date-control review follow-up

- Candidate UI commit: `fd5562896a81568d6dcb9ceb3466f1aa72300e6a`.
- Focused Vitest after the date-control change: 3 files, 24 tests passed (calendar list, filters and UTC+07 date behavior).
- `pnpm lint`: passed with 10 existing warnings in unrelated files; targeted ESLint on `economic-calendar-list.tsx` passed without warnings or errors.
- `pnpm typecheck`, `pnpm build`, `pnpm test:contract` (101 operations), Prettier check and `git diff --check` passed. Typecheck was rerun after the build completed because an initial overlapping run observed incomplete generated `.next/types` output.
- The 20 offline renders listed above were captured from this UI candidate and opened for comparison. They confirm the desktop date controls stay grouped, the 768px and 1440px layout changes, both themes, and the open mobile filter result. The fixture omits the application shell and sidebar; browser interaction and live API/auth behavior remain with QA/review.

The local system Chromium could not start because required shared libraries were absent; the focused captures above were produced using the managed offline fixture renderer. These are local component renders, not browser QA on the Preview deployment. Live API behavior, real permission combinations, Vietnamese rendering, 200% zoom, keyboard and touch operation, and return-from-detail browser flow remain with QA/review. No dev deployment was run in Implement; merge, dev delivery and delivered-revision verification belong to In Review.

## Loading skeleton review follow-up

- Candidate UI revision: [`cde0d46a2f00a0d4236b5f99e562ff802c629f20`](https://github.com/signapse-group/signapse-ui/commit/cde0d46a2f00a0d4236b5f99e562ff802c629f20) on PR #277. This resolves the latest loading-layout review note by matching the loaded date strip's responsive order: date controls, timezone/count/Jump metadata, then week strip on desktop; date controls, week strip, then metadata on mobile.
- Design references: SIGN-45 attachments 10461 (mobile), 10460 (compact), 10459 (wide dark) and 10463 (wide light). The mobile Previous/Next placeholders use the loaded 44px controls; desktop controls use their compact sizes.
- Renderer: managed offline Chromium fixture renderer, 100% CSS zoom and default device scale 1. The self-contained fixture server-renders the candidate `EconomicCalendarListSkeleton` and uses the candidate build CSS and system tokens. It includes 16px content padding but omits the application header/sidebar; it verifies route-content geometry, not shell geometry or browser behavior.
- State: English loading state, no API data. Captured 2026-12-15 and inspected each viewport in both light and dark themes. Metadata keeps the event count on mobile and wide layouts, hides it in compact mode, and retains timezone and Jump placeholders. No clipping or page-level horizontal overflow is visible in these route-content renders.

| Viewport    | Layout and comparison                                                                            | Light                                     | Dark                                     |
| ----------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------- | ---------------------------------------- |
| 390 × 844   | Mobile cards; 44px Previous/Next controls, week strip and metadata stack in the loaded order.    | [PNG](loading-review-390x844-light.png)   | [PNG](loading-review-390x844-dark.png)   |
| 767 × 900   | Mobile cards immediately below the 768px breakpoint; navigation and metadata remain visible.     | [PNG](loading-review-767x900-light.png)   | [PNG](loading-review-767x900-dark.png)   |
| 768 × 900   | Compact table at the breakpoint; compact date controls and right-aligned timezone/Jump metadata. | [PNG](loading-review-768x900-light.png)   | [PNG](loading-review-768x900-dark.png)   |
| 820 × 900   | Compact table; the same date strip and metadata alignment remain in place.                       | [PNG](loading-review-820x900-light.png)   | [PNG](loading-review-820x900-dark.png)   |
| 1439 × 1024 | Compact table immediately below the wide breakpoint; Impact remains hidden.                      | [PNG](loading-review-1439x1024-light.png) | [PNG](loading-review-1439x1024-dark.png) |
| 1440 × 1024 | Wide table at the breakpoint; Impact and event-count placeholders appear.                        | [PNG](loading-review-1440x1024-light.png) | [PNG](loading-review-1440x1024-dark.png) |
| 1520 × 1024 | Wide table; date controls stay grouped left and metadata stays right.                            | [PNG](loading-review-1520x1024-light.png) | [PNG](loading-review-1520x1024-dark.png) |

- The component test checks the loading region, control placeholders, metadata and week-strip order. Focused Vitest passed (1 test); `pnpm build`, `pnpm typecheck`, targeted ESLint, Prettier check and `git diff --check` passed.
- These are synthetic local renders, not Preview browser QA. The existing QA handoff still owns live permission/API behavior, 200% zoom, keyboard/touch operation and detail/back browser flow.

## Event-count breakpoint follow-up

- Candidate UI and tests: [`6c84e048f14ed890bbe86d6d00711fecd731ae90`](https://github.com/signapse-group/signapse-ui/commit/6c84e048f14ed890bbe86d6d00711fecd731ae90). The count is now visible throughout Mobile (`<768px`), hidden in Compact (`768px–1439px`), and visible in Wide (`≥1440px`); the loading placeholder uses the same breakpoints.
- Design references: SIGN-45 attachment 10461 (Mobile, with the count) and 10460 (Compact, without the count). Both layouts retain their approved date controls, week strip, toolbar, and content grouping.
- Renderer: managed offline Chromium fixture renderer at 100% CSS zoom and device scale factor 1. The self-contained route fixtures were updated with this candidate's event-count utility classes; their embedded stylesheet already includes those generated responsive utility rules. The fixture omits the application header and sidebar, so sidebar mode is not rendered. The list state is English with 12 synthetic releases, fixed clock 2026-10-01 15:45 UTC+07:00, no filters, and Sync visible in the synthetic permission context. The loading state has no data. Both states were captured in light and dark themes.

| State and viewport     | Comparison                                                                                                          | Light                                        | Dark                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------- |
| Loaded list, 767 × 900 | Mobile cards; “12 events” appears with timezone and Jump to now, matching 10461. No horizontal overflow is visible. | [PNG](review-list-boundary-767-light.png)    | [PNG](review-list-boundary-767-dark.png)    |
| Loaded list, 768 × 900 | Compact table; event count is hidden, matching 10460. No horizontal overflow is visible.                            | [PNG](review-list-boundary-768-light.png)    | [PNG](review-list-boundary-768-dark.png)    |
| Loading, 767 × 900     | Mobile skeleton shows the count placeholder with timezone and Jump to now.                                          | [PNG](loading-review-boundary-767-light.png) | [PNG](loading-review-boundary-767-dark.png) |
| Loading, 768 × 900     | Compact skeleton hides the count placeholder and keeps timezone and Jump to now.                                    | [PNG](loading-review-boundary-768-light.png) | [PNG](loading-review-boundary-768-dark.png) |

- Focused Vitest passed for the list and skeleton components: 18 tests. Targeted ESLint, Prettier, `pnpm build`, and `pnpm typecheck` passed. These renders are synthetic local evidence, not Preview browser QA; the existing QA handoff remains unchanged.
