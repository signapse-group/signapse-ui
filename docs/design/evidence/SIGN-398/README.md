# SIGN-398 workspace management evidence

## Accepted design source

The approved Jira PNGs on [SIGN-36](https://signapse-group.atlassian.net/browse/SIGN-36) were downloaded and inspected: create name step 10350 (`pkQ9p.png`, 1520×1024) and 10353 (`Qt4hz.png`, 390×844); asset step 10357 (`NuEHG.png`, 1520×1024) and 10361 (`b1CDBn.png`, 390×844); selected-assets boundary 10369 (`DTBJR.png`); discard confirmation 10371 (`Q6TUO.png`, 1520×1024) and 10374 (`I8iOa.png`, 390×844); and created Overview 10377 (`J1t7m.png`, 1520×1375). Rename reference 10380 (`uof7S.png`, 1520×1568) shows a non-current workspace. [SIGN-37](https://signapse-group.atlassian.net/browse/SIGN-37) selector references are 10351 (`uHIMN.png`, 1520×1568) and 10355 (`voYI4.png`, 360×844).

The implementation follows the approved two-step form, fixed modal title and footer, scrollable asset list, selected-asset summary, discard confirmation and row-specific rename patterns. SIGN-398's 13 December resolution explicitly removed `test:browser` and local-render output as In Review requirements. No candidate screenshot or local render comparison is claimed. Manual visual verification remains with QA on dev in Vietnamese and English at desktop and mobile sizes, as assigned to SIGN-400 and SIGN-403.

Pen operations are restricted to the Pen Desktop MCP on the coordinator's Windows workstation. That authorized MCP is unavailable on this server, so no Pen operation was attempted.

## Candidate behavior and API contract

- The workspace selector opens the existing two-step `WorkspaceCreationForm` from the selected workspace. Its draft starts blank; Back preserves the step data; Cancel, close, Escape and outside click close a blank draft and confirm before discarding a dirty draft.
- Create sends the selected asset IDs with one request UUID. An uncertain outcome is reconciled with the same UUID and equivalent payload. The API contract says this replays the same create rather than creating a duplicate. The action verifies the response and initial watchlist before success; success navigates to the new workspace Overview.
- Rename is attached to each workspace row and sends the selected workspace ID with only `{ name }`. The action validates the response and reads the workspace list again to confirm the target ID, saved name and unchanged current workspace.
- The dev OpenAPI document was fetched on 2026-12-13 at 13:01 UTC (`info.version` `v0`). It documents `POST /me/workspaces` as requiring `workspace:create` and `watchlist:create`, with a nonempty asset list and UUID `requestId`; `PUT /me/workspaces/{id}` requires `workspace:update`. The fetched document did not include `info.x-build-revision`, despite describing that field as producer-build metadata.
- `GET /watchlists` is scoped to the current workspace, and the document publishes no endpoint-specific `$filter` business fields. Create makes the new workspace current, allowing the initial list to be checked then. During a rename of a non-current workspace, FE cannot read that workspace's saved watchlist while another workspace remains current. Rename does not mutate watchlists; QA should verify the target's saved list on dev.

## Local verification

- `pnpm exec vitest run --reporter=dot` — 150 files, 1,633 tests passed.
- Focused workspace action and switcher tests — 2 files, 46 tests passed, including focus movement and rename error retention.
- `pnpm lint` — 0 errors and 11 warnings in existing files outside this change.
- `pnpm typecheck` — passed.
- `pnpm build` — passed.
- `pnpm test:contract` — fixture consistency passed for 91 operations.
- `node --test scripts/verify-deploy.test.mjs` — 5 tests passed.
- Prettier check and `git diff --check` — passed.

Manual dev checks assigned to QA are listed above; this evidence does not claim those checks have run.
