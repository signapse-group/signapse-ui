# SIGN-398 workspace management evidence

## Accepted design source

The approved Jira PNGs on [SIGN-36](https://signapse-group.atlassian.net/browse/SIGN-36) were downloaded and inspected: create name step 10350 (`pkQ9p.png`, 1520×1024) and 10353 (`Qt4hz.png`, 390×844); asset step 10357 (`NuEHG.png`, 1520×1024) and 10361 (`b1CDBn.png`, 390×844); selected-assets boundary 10369 (`DTBJR.png`); discard confirmation 10371 (`Q6TUO.png`, 1520×1024) and 10374 (`I8iOa.png`, 390×844); and created Overview 10377 (`J1t7m.png`, 1520×1375). Rename reference 10380 (`uof7S.png`, 1520×1568) shows a non-current workspace. [SIGN-37](https://signapse-group.atlassian.net/browse/SIGN-37) selector references are 10351 (`uHIMN.png`, 1520×1568) and 10355 (`voYI4.png`, 360×844).

The approved composition calls for a two-step form, fixed modal title/footer, scrollable asset list, persistent selected-asset summary, discard confirmation and row-specific rename. SIGN-398's 13 December resolution removed `test:browser` and local-render output as In Review requirements. On 2026-12-14 at 16:26 UTC, the authenticated fetch for code candidate `455b0d7d4da38ccf91c22457d22c5a2acb4e5998` returned HTTP 429 with the Vercel Security Checkpoint. No candidate render or visual comparison is claimed. Before merge, the independent reviewer should compare the blank name and selected-assets steps with fixed Selected/footer at desktop 1520×1024 and modal mobile 390×844; dirty-draft confirmation at desktop/mobile; Overview B; non-current row rename; and selector at desktop 1520×1568 and mobile 360×844. Record candidate SHA, locale, dark theme, state, viewport, text fit and matching/differing layout relationships in Vietnamese and English. Manual dev verification remains with QA in Vietnamese and English at desktop and mobile sizes, as assigned to SIGN-400 and SIGN-403.

Pen operations are restricted to the Pen Desktop MCP on the coordinator's Windows workstation. That authorized MCP is unavailable on this server, so no Pen operation was attempted.

## Candidate behavior and API contract

- The workspace selector opens the existing two-step `WorkspaceCreationForm` from the selected workspace. Its draft starts blank; Back preserves the step data; Cancel, close, Escape and outside click close a blank draft and confirm before discarding a dirty draft.
- Create sends the selected asset IDs with one request UUID. An uncertain outcome is reconciled by replaying the same UUID and equivalent payload. The action confirms the returned ID/name against the user's workspace list. If B remains current, it verifies the current workspace and, when permitted, the initial asset IDs before opening Overview B. If a later action has made A current, it confirms B by ID/name, closes the modal and refreshes without emitting a workspace-switch event; it never changes current back to B or sends a new create ID. The API guarantees atomic creation of B and its initial watchlist, while `watchlist:read` remains a separate permission.
- Rename is attached to each workspace row and sends the selected workspace ID with only `{ name }`. The action validates the response and reads the workspace list again to confirm the target ID, saved name and unchanged current workspace.
- `GET /watchlists` is scoped to the current workspace, and the document publishes no endpoint-specific `$filter` business fields. During a rename of a non-current workspace, FE cannot read that workspace's saved watchlist while another workspace remains current. Rename sends only `{ name }` and does not mutate watchlists; QA should verify the target's saved list on dev.

The current dev OpenAPI was fetched without cache on 2026-12-14 at 16:17 UTC from <https://dev-api.signapse.cloud/v3/api-docs> (`info.version` `v0`, root `x-build-revision` `8f613efb5970317e1607ac283291cfda373876fe`). `POST /me/workspaces` requires `workspace:create`, `watchlist:create`, a UUID `requestId` and `{ name, assetIds }`. It atomically creates the workspace and initial watchlist; the 200 `WorkspaceResponse` requires non-null `id`, `name` and `currentWorkspace`. Replaying the same UUID with equivalent normalized input returns the same workspace and its current-selection status without overriding a later selection; reusing the UUID with different input returns HTTP 409. `GET /me/workspaces` requires `workspace:read` and returns only the user's owned workspaces. `GET /watchlists` requires the separate `watchlist:read` permission. `PUT /me/workspaces/{id}` requires `workspace:update` and returns the saved workspace.

## Local verification

Code candidate `455b0d7d4da38ccf91c22457d22c5a2acb4e5998` on `codex/SIGN-398-workspace-management` is based on `origin/dev` revision `5885dc563c8c7bd281a5fc9e71f001b5e9ed3c1e`; PR #241 targets `dev`.

- `pnpm exec vitest run tests/api/workspaces-action.test.ts tests/components/workspace-switcher.component.test.tsx tests/components/asset-selection-grid.component.test.tsx --reporter=dot` — 3 files, 63 tests passed. Includes action/HTTP behavior, keyboard/focus and asset selection, name-only dirty-draft confirmation, same-ID reconciliation, and preserving a later current workspace.
- `pnpm lint` — 0 errors and 10 warnings in unchanged files.
- `pnpm typecheck` and `pnpm build` passed after `pnpm install --frozen-lockfile` restored four packages already present in the lockfile.
- `pnpm test:contract` — fixture consistency passed for 99 operations.
- Prettier check and `git diff --check` passed.
- GitHub `Verify / check` from this PR's `pull_request` event passed on code candidate `455b0d7d4da38ccf91c22457d22c5a2acb4e5998` ([run](https://github.com/signapse-group/signapse-ui/actions/runs/49333319063/job/151808193647)); this ran the repository's `pnpm test:quality` suite.
- Vercel Preview builds passed for [signapse-ui](https://vercel.com/signapse/signapse-ui/8LG87s4Vqyhq1L26MekgHDfeCGmB) and [signapse-prod](https://vercel.com/signapse/signapse-prod/CuJAQkJNQpNmoPcuwrPSsBTBeWfy) on this code candidate.
- The full local Vitest suite was not rerun. Historical checks on earlier candidates are preserved in PR #241; they are not evidence for the rebased candidate.

The local visual comparison remains unavailable because the authenticated Preview fetch was challenged as recorded above. Manual dev checks assigned to QA are listed above; this evidence does not claim those checks have run.
