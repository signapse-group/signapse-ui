# SIGN-398 workspace management evidence

## Accepted design source

The approved PNGs on [SIGN-36](https://signapse-group.atlassian.net/browse/SIGN-36) were downloaded and inspected. The create flow uses attachment 10350 (`pkQ9p.png`, 1520×1024) and 10353 (`Qt4hz.png`, 390×844) for the name step; 10357 (`NuEHG.png`, 1520×1024) and 10361 (`b1CDBn.png`, 390×844) for asset selection; 10369 (`DTBJR.png`) for the selected-assets/count boundary; and 10371 (`Q6TUO.png`, 1520×1024) and 10374 (`I8iOa.png`, 390×844) for discard confirmation. Attachment 10377 (`J1t7m.png`, 1520×1375) shows Overview after creation. Attachment 10380 (`uof7S.png`, 1520×1568) shows renaming a non-current workspace. SIGN-37 selector references are attachment 10351 (`uHIMN.png`, 1520×1568) and 10355 (`voYI4.png`, 360×844).

The Pen Desktop MCP authorized for Pen operations is unavailable on this server, so no Pen operation was attempted. The Jira PNGs above are the accepted design references used for implementation.

## Candidate behavior and API contract

- The switcher opens the existing two-step `WorkspaceCreationForm` from the currently selected workspace. It retains a blank initial draft, and dirty drafts use an AlertDialog for dismissal. Back preserves the form state.
- The create action sends the selected asset IDs and one request UUID. Uncertain outcomes replay the same request and payload, then verify the returned workspace ID, name, current state and initial watchlist before reporting success. Success navigates to the new workspace Overview.
- Rename is attached to each workspace row and sends the exact selected ID. The action validates the response and reads the workspace list again to confirm the new name and unchanged current workspace.
- The dev OpenAPI document was fetched at `2026-12-07 11:08:26 UTC`, build revision `987c43011b91d99416d12492f95f19a431d2c057`. SIGN-771's accepted producer decision says create responses emit the new workspace `id`, `name` and `currentWorkspace`; the consumer remains strict because OpenAPI still marks only `currentWorkspace` required.
- `GET /watchlists` exposes only the current workspace's list. The FE cannot read a non-current workspace's watchlist while another workspace remains current. Rename sends only `{ name }` and does not alter watchlist data; QA must verify the non-current target's saved list on dev after delivery.

## Local checks

- `pnpm lint` — passed with 0 errors; 14 existing warnings were reported outside the changed files.
- `pnpm typecheck` — passed.
- Focused workspace API, switcher, workspace-context and workspace-active tests — 4 files, 59 tests passed.
- Full Vitest suite — 148 files, 1613 tests passed.
- `pnpm test:contract` — fixture consistency passed for 89 operations.
- `pnpm build` — passed.
- `node --test scripts/verify-deploy.test.mjs` — 5 tests passed.
- Prettier check and `git diff --check` — passed.

## Browser render still required

No candidate screenshot or visual comparison was produced. The required local wrapper `/opt/apps/symphony/runtime/run-fe-browser "$PWD"` failed because it invokes `pnpm test:browser`, which is not defined in this checkout (`ERR_PNPM_RECURSIVE_EXEC_FIRST_FAIL: Command "test:browser" not found`). The application has no Playwright dependency or browser spec. Unit and component tests verify behavior and keyboard focus, but they do not establish the rendered comparison or desktop/mobile layout.

The missing observation is the candidate's rendered create name step, asset step, dirty discard dialog, post-create Overview and per-row rename against the accepted references above at desktop 1520×1024 and mobile 390×844 (selector mobile reference is 360×844), in Vietnamese and English. A current local browser harness is needed to produce and inspect those renders. The required delivery comparison and cross-browser visual observations remain with the tooling owner and reviewer/QA; this document does not claim them as passed.
