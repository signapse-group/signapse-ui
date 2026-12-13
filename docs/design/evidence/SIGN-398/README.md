# SIGN-398 workspace management evidence

## Accepted design source

The approved Jira PNGs on [SIGN-36](https://signapse-group.atlassian.net/browse/SIGN-36) were downloaded and inspected: create name step 10350 (`pkQ9p.png`, 1520×1024) and 10353 (`Qt4hz.png`, 390×844); asset step 10357 (`NuEHG.png`, 1520×1024) and 10361 (`b1CDBn.png`, 390×844); selected-assets boundary 10369 (`DTBJR.png`); discard confirmation 10371 (`Q6TUO.png`, 1520×1024) and 10374 (`I8iOa.png`, 390×844); and created Overview 10377 (`J1t7m.png`, 1520×1375). Rename reference 10380 (`uof7S.png`, 1520×1568) shows a non-current workspace. [SIGN-37](https://signapse-group.atlassian.net/browse/SIGN-37) selector references are 10351 (`uHIMN.png`, 1520×1568) and 10355 (`voYI4.png`, 360×844).

The implementation follows the approved two-step form, fixed modal title and footer, scrollable asset list, selected-asset summary, discard confirmation and row-specific rename patterns. SIGN-398's 13 December resolution removed `test:browser` and local-render output as In Review requirements. At 2026-12-13 14:53 UTC, the candidate Preview URL redirected this session to Vercel login, so no candidate screenshot or visual comparison is claimed. The independent reviewer must still compare the candidate with these references before merge; this remains a pre-merge review item, not an In Review gate. Manual dev verification remains with QA in Vietnamese and English at desktop and mobile sizes, as assigned to SIGN-400 and SIGN-403.

Pen operations are restricted to the Pen Desktop MCP on the coordinator's Windows workstation. That authorized MCP is unavailable on this server, so no Pen operation was attempted.

## Candidate behavior and API contract

- The workspace selector opens the existing two-step `WorkspaceCreationForm` from the selected workspace. Its draft starts blank; Back preserves the step data; Cancel, close, Escape and outside click close a blank draft and confirm before discarding a dirty draft.
- Create sends the selected asset IDs with one request UUID. An uncertain outcome is reconciled with the same UUID and equivalent payload. The API contract says this replays the same create rather than creating a duplicate. The action verifies the returned ID, name and current state, then reads back the current workspace. When the user also has `watchlist:read`, it verifies the initial asset IDs; without that separate permission, it trusts the API's atomic create contract and does not leave an authorized create stuck in an uncertain state. Success navigates to the new workspace Overview.
- Rename is attached to each workspace row and sends the selected workspace ID with only `{ name }`. The action validates the response and reads the workspace list again to confirm the target ID, saved name and unchanged current workspace.
- The dev OpenAPI document was fetched on 2026-12-13 at 13:01 UTC (`info.version` `v0`). It documents `POST /me/workspaces` as requiring `workspace:create` and `watchlist:create`, with a nonempty asset list and UUID `requestId`; `PUT /me/workspaces/{id}` requires `workspace:update`. The fetched document did not include `info.x-build-revision`, despite describing that field as producer-build metadata.
- `GET /watchlists` is scoped to the current workspace, and the document publishes no endpoint-specific `$filter` business fields. Create makes the new workspace current, allowing the initial list to be checked then. During a rename of a non-current workspace, FE cannot read that workspace's saved watchlist while another workspace remains current. Rename does not mutate watchlists; QA should verify the target's saved list on dev.

The current dev OpenAPI was fetched with cache bypass on 2026-12-13 at 14:53 UTC from <https://dev-api.signapse.cloud/v3/api-docs> (`info.version` `v0`, root-level `x-build-revision` `2d6abdb2c57c3124cb09baaf6f2864264b9ec296`). It confirms `POST /me/workspaces` requires a UUID `requestId` query parameter and `{ name, assetIds }` body, atomically creates the workspace and initial watchlist, selects it as current, and replays the same workspace for the same request ID and normalized input. Its response schema requires `currentWorkspace` but leaves `id` and `name` optional, so the FE continues to require all three fields before claiming a confirmed result, as directed in the accepted SIGN-398 handoff. `GET /watchlists` separately requires `watchlist:read`; the additional-workspace flow now skips only that optional readback when the permission is absent. `PUT /me/workspaces/{id}` requires `workspace:update` and returns the saved workspace.

## Local verification

- Focused workspace action, switcher and asset-grid tests — 3 files, 58 tests passed, including the missing `watchlist:read` reconciliation path, keyboard/focus, create errors and row rename.
- `pnpm exec vitest run --reporter=dot` — 152 files, 1,659 tests passed.
- `pnpm lint` — 0 errors and 10 warnings in unrelated existing files.
- `pnpm typecheck` and `pnpm build` — passed.
- `pnpm test:contract` — fixture consistency passed for 96 operations.
- Prettier check and `git diff --check` — passed.
- `node --test scripts/verify-deploy.test.mjs` — 5 tests passed on the previous candidate; its inputs and script are unchanged.

Manual dev checks assigned to QA are listed above; this evidence does not claim those checks have run.
