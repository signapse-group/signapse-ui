# SIGN-398 workspace management evidence

## Latest candidate — desktop workspace selector comparison — 2026-12-15

UI code candidate `0dc74f0f` was compared with [SIGN-37 attachment 10351](https://signapse-group.atlassian.net/browse/SIGN-37?focusedAttachmentId=10351), `uHIMN.png`, at 1520×1568. The candidate render shows the selector open on the Overview with the sidebar expanded, dark theme, English locale, and `US Market Watch` current.

- The trigger sits in the same header slot before Notes, language and theme controls. The open menu aligns to the trigger's left edge and has the same 288px width and vertical start as the reference.
- The current workspace row has the reference highlight, check and Active label. Every row has its rename action; Create workspace remains visible below the workspace list.
- `US Market Watch` and `Crypto Research` fit without clipping. No selector layout or text-fit discrepancy remains in this state.
- [Candidate selector render — 1520×1568](rendered-final/selector-open-desktop-en-0dc74f0.png)

The fixture uses the candidate `WorkspaceSwitcher`, repository `AppHeader`, production CSS, fonts and button primitives with synthetic workspace data. Its breadcrumb and non-target header controls are local fixtures; the Overview content is a placeholder. It makes no API calls and does not establish live behavior.

The current dev OpenAPI was fetched without cache at `2026-12-15T05:44:43Z` from <https://dev-api.signapse.cloud/v3/api-docs>, root `x-build-revision` `5c28d2d2280ddeda35e41276551b4106f2d6f196`. `POST /me/workspaces` requires `workspace:create`, `watchlist:create`, a UUID `requestId` and `{ name, assetIds }`; the response requires `id`, `name` and `currentWorkspace`, and replay returns the same workspace without overriding a later selection. `GET /me/workspaces` returns owned workspaces. `PUT /me/workspaces/{id}` requires `workspace:update` and returns the saved workspace. `GET /watchlists` requires `watchlist:read` and is scoped to the current workspace; QA follows the accepted readback sequence in Jira comment 12553.

Local verification on code candidate `0dc74f0f`: focused Vitest passed (3 files, 65 tests); targeted ESLint passed with 0 warnings; `pnpm typecheck`, `pnpm build`, `pnpm test:contract` (99 operations), Prettier and `git diff --check` passed. Current-head GitHub Verify and both Vercel Preview checks are required after this evidence update.

## Latest candidate — mobile workspace selector comparison — 2026-12-15

UI code candidate `f064f2b1c79ddca195be2474ce05da7b75fbfce0` was compared with [SIGN-37 attachment 10355](https://signapse-group.atlassian.net/browse/SIGN-37?focusedAttachmentId=10355), `voYI4.png`, at 360×844 in dark theme and English. The mobile selector is open with five workspaces; the selected row and two long workspace names are visible.

- The workspace trigger, five-row menu, selected-row highlight/check/Active label, per-row rename actions, Create workspace and Manage tracked assets actions are visible without clipping. The popup is 288px wide and starts at the same vertical position as the reference.
- Both long names wrap to two lines. The candidate current name breaks after “North”; the reference breaks after the em dash. The full name, Active label, check and rename action remain visible in either layout.
- [Candidate mobile selector render — 360×844](rendered-final/selector-open-mobile-en-f064f2b1.png)

The capture uses the candidate `WorkspaceSwitcher`, `AppHeader` and `MobileMoreMenu` with production CSS and fonts, plus synthetic workspace rows. Breadcrumb, sidebar and Overview content are fixture content. It makes no API calls and does not establish live behavior. The desktop selector comparison above remains applicable because the later name-size adjustment is mobile-only.

The dev OpenAPI was fetched without cache at `2026-12-15T08:24:44Z` from <https://dev-api.signapse.cloud/v3/api-docs>, root `x-build-revision` `14ee22dfdf4cad5f676d1723150853922aef2a63`. The create operation documents HTTP 400 for invalid input or quota, 403 for missing `workspace:create` or `watchlist:create`, and 409 when a `requestId` is reused with different input. The FE maps 400 and 403 to localized copy and uses a safe localized fallback for other definitive failures; raw upstream text is not shown. An unsuccessful replay remains uncertain and retains the original request UUID and payload. The live schema still requires `id`, `name` and `currentWorkspace` in the workspace response; list and rename permissions and readback behavior match the consumer code.

Local checks on candidate `f064f2b1c79ddca195be2474ce05da7b75fbfce0`: focused Vitest passed (3 files, 72 tests); `pnpm typecheck`, `pnpm build`, and `pnpm test:contract` (99 operations) passed; targeted ESLint, Prettier and `git diff --check` passed. The required current-head `Verify / check` and both Vercel Preview builds are tracked on PR #241. `test:browser` and live feature checks on dev were not run; SIGN-400 and SIGN-403 own the manual dev checks.

## Accepted design source

The approved Jira PNGs on [SIGN-36](https://signapse-group.atlassian.net/browse/SIGN-36) were downloaded and inspected: create name step 10350 (`pkQ9p.png`, 1520×1024) and 10353 (`Qt4hz.png`, 390×844); asset step 10357 (`NuEHG.png`, 1520×1024) and 10361 (`b1CDBn.png`, 390×844); selected-assets boundary 10369 (`DTBJR.png`); discard confirmation 10371 (`Q6TUO.png`, 1520×1024) and 10374 (`I8iOa.png`, 390×844); and created Overview 10377 (`J1t7m.png`, 1520×1375). Rename reference 10380 (`uof7S.png`, 1520×1568) shows a non-current workspace. [SIGN-37](https://signapse-group.atlassian.net/browse/SIGN-37) selector references are 10351 (`uHIMN.png`, 1520×1568) and 10355 (`voYI4.png`, 360×844).

The approved composition calls for a two-step form, fixed modal title/footer, scrollable asset list, persistent selected-asset summary, discard confirmation and row-specific rename. The assigned Verification does not require `test:browser` or a local render to move this candidate to In Review; it asks for a design comparison when the Preview is accessible or still-valid rendered evidence exists. The authenticated fetch for earlier PR HEAD `8884a5e65f9bde4362a9ce39b79cee65c1003f6b` returned HTTP 429 with `x-vercel-mitigated: challenge`; no render was claimed for that revision. The current mobile selector comparison is recorded above. Blank name/selected-asset steps, Overview B and row rename do not have current-candidate renders in this evidence. QA's manual dev verification remains assigned to SIGN-400 and SIGN-403 in Vietnamese and English on desktop and mobile.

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
- GitHub `Verify / check` from this PR's `pull_request` event passed on code candidate `455b0d7d4da38ccf91c22457d22c5a2acb4e5998` ([run](https://github.com/signapse-group/signapse-ui/actions/runs/49333319063/job/151808193647)); this ran the repository's `pnpm test:quality` suite. Current PR HEAD `8884a5e65f9bde4362a9ce39b79cee65c1003f6b` adds only evidence documentation and also passed `Verify / check` ([run](https://github.com/signapse-group/signapse-ui/actions/runs/49335196219/job/151814978460)).
- Vercel Preview builds passed on current PR HEAD for [signapse-ui](https://vercel.com/signapse/signapse-ui/Hmi9WQvwUqvMARSEbgFHV3Vq6cyv) and [signapse-prod](https://vercel.com/signapse/signapse-prod/DtUJETt9VRd99H8gu3Y5nPd1y3Lo). The Preview page itself returned the Vercel challenge documented above.
- The full local Vitest suite was not rerun. Focused tests and local checks ran on code candidate `455b0d7`; current PR HEAD changes only evidence documentation, and its required CI/Preview checks passed.

The local visual comparison remains unavailable because the authenticated Preview fetch was challenged as recorded above. Manual dev checks assigned to QA are listed above; this evidence does not claim those checks have run.

## Follow-up implementation and contract check — 2026-12-14

Code commit `6240c716` addresses the remaining keyboard/focus check for renaming a non-current workspace: the rename dialog focuses the name field when it opens and restores focus to the workspace selector when it closes. A component regression opens the non-current row action by keyboard, verifies focus in the name field, and closes with both Escape and Cancel.

Local checks on that code commit:

- `pnpm exec vitest run tests/api/workspaces-action.test.ts tests/components/workspace-switcher.component.test.tsx tests/components/asset-selection-grid.component.test.tsx --reporter=dot` — 3 files, 65 tests passed.
- `pnpm lint` — 0 errors, 10 warnings in unchanged files.
- `pnpm typecheck` — passed after the production build generated `.next/types`.
- `pnpm build` — passed.
- `pnpm test:contract` — fixture consistency passed for 99 operations.
- Prettier check and `git diff --check` — passed.

The current dev OpenAPI was fetched at 2026-12-14 17:36 UTC from <https://dev-api.signapse.cloud/v3/api-docs>, producer revision `8f613efb5970317e1607ac283291cfda373876fe`. `GET /me/workspaces` returns owned workspace IDs, names and current selection. `GET /watchlists` requires `watchlist:read` and only returns the current workspace's watchlists; `PUT /me/workspaces/{id}` requires `workspace:update` and returns the saved workspace, not its watchlist. There is no published non-current watchlist read. The FE rename request sends only `{ name }`, so it does not change the target watchlist, but FE cannot read back B's saved watchlist while A remains current. Jira comment 12527 asks the coordinator/API owner to resolve this AC-3 verification gap; no accepted resolution is recorded yet. Do not change current workspace to work around the missing read contract.

The current-candidate visual comparison is not claimed: Preview access for the previous candidate returned HTTP 429, and this follow-up did not generate a local render. The assigned Verification does not require `test:browser` or a local render for In Review. The accepted Jira references were rechecked against the live attachment list: SIGN-36 IDs 10350, 10353, 10357, 10361, 10369, 10371, 10374, 10377 and 10380; SIGN-37 IDs 10351 and 10355. The authorized Pen Desktop MCP is unavailable on this server; no Pen operation was attempted.

## Follow-up after accepted QA path — 2026-12-15

Coordinator comment [12553](https://signapse-group.atlassian.net/browse/SIGN-398?focusedCommentId=12553) resolves blocker 12529 and accepts a manual readback sequence for SIGN-36 AC-4 without changing the requirement to preserve B's ID, watchlist and current selection:

1. With B current, record B's ID and every page of B's watchlist as the baseline.
2. Select A before the rename case. While A is current, rename B from B's own selector row. Verify the update targets B's ID, sends only `{ name }`, does not call set-current, and the reread list still shows B's ID/new name with A current.
3. After recording step 2, separately select B through the SIGN-37 selector. Confirm B's ID and compare every page of its watchlist with the baseline.

The FE rename path does not change current. The final watchlist comparison is QA-owned on dev; it happens after the separate SIGN-37 selection step because the published `GET /watchlists` contract reads only the current workspace.

The dev OpenAPI was fetched without cache at `2026-12-15T03:32:29Z` from <https://dev-api.signapse.cloud/v3/api-docs>, producer revision `2970f6ed299f2de0999fe056a18db51c1f01a407`. `POST /me/workspaces` requires `workspace:create`, `watchlist:create`, a UUID `requestId`, and `{ name, assetIds }`; it atomically creates B with its initial watchlist and returns required non-null `id`, `name` and `currentWorkspace`. Replaying the same request and normalized input resolves the same workspace without overriding a later selection. `GET /me/workspaces` requires `workspace:read` and returns owned workspaces with ID, name and current state. `PUT /me/workspaces/{id}` requires `workspace:update` and returns the saved workspace. `GET /watchlists` requires `watchlist:read` and returns only the current workspace's list. The separate `PATCH /me/workspaces/{id}/set-current` operation requires `workspace:read` and can be used by QA after the rename readback.

Local checks were rerun on code candidate `997e0d9b09b6061119a6d52044c01ac504d1217f`; no product code changed after its tested code commit `6240c716b7d4e706d2afb1f460135e55e16f0bc7`:

- Focused Vitest — 3 files, 65 tests passed, including HTTP/action, row-specific rename, create reconciliation, draft discard, keyboard and focus behavior.
- `pnpm lint` — 0 errors; 10 warnings in unchanged files.
- `pnpm typecheck` and `pnpm build` — passed.
- `pnpm test:contract` — fixture consistency passed for 99 operations.
- Prettier check — passed.

The `Verify / check` job and both Vercel Preview builds passed on `997e0d9`. A fresh authenticated fetch of the UI Preview at `2026-12-15T03:32:29Z` returned HTTP 429 / Vercel Security Checkpoint, so no candidate render or visual comparison is claimed. Current Jira Verification allows In Review without `test:browser` or a local render; QA still owns the assigned manual dev cases. The current accepted design PNG IDs and filenames were matched to the live SIGN-36/SIGN-37 attachment lists and inspected in this session. Pen operations were not attempted because the authorized Pen Desktop MCP is unavailable on this server.

Manual dev handoff remains with QA:

- **SIGN-400:** Vietnamese and English on desktop and mobile. Verify both create steps, shared footer, keyboard/focus, blank and dirty Cancel/×/Escape/outside close, Keep editing/discard, Back preserving draft, creation of B and Overview, same-request replay after lost response, and current/non-current row rename with whitespace/save errors retaining input. For non-current B, capture the watchlist baseline with B current, rename B while A stays current, record ID/name/current before the next step, then separately select B and compare all watchlist pages to the baseline.
- **SIGN-403:** Compare selector rows, current workspace and displayed names after create/rename with SIGN-37 on desktop/mobile in Vietnamese and English.

## Dirty-draft confirmation design comparison — 2026-12-15

Code candidate `cf51f91c19f88c8465155a21bf025fd832fd0424` updates the confirmation to use the compact centered `AlertDialog` composition while retaining a 384px desktop width and a viewport-fitted mobile width. The render fixture opens the real `WorkspaceSwitcher` create flow, enters a name, advances to asset selection, and cancels; it uses synthetic workspace/assets and makes no API calls.

Compared with the accepted [SIGN-36 desktop frame 10371](https://signapse-group.atlassian.net/browse/SIGN-36?focusedAttachmentId=10371) at 1520×1024 and [mobile frame 10374](https://signapse-group.atlassian.net/browse/SIGN-36?focusedAttachmentId=10374) at 390×844, all four dark-theme renders match the centered trash icon and copy hierarchy and equal-width footer actions. Vietnamese and English titles, descriptions, and actions fit without clipping or page overflow. The underlying create step remains visible under the confirmation overlay.

The candidate renders were captured with `/opt/apps/symphony/runtime/render-fe-fixture`, opened and checked at the recorded viewports:

- [English desktop — 1520×1024](rendered-final/discard-confirmation-en-desktop-cf51f91.png)
- [English mobile — 390×844](rendered-final/discard-confirmation-en-mobile-cf51f91.png)
- [Vietnamese desktop — 1520×1024](rendered-final/discard-confirmation-vi-desktop-cf51f91.png)
- [Vietnamese mobile — 390×844](rendered-final/discard-confirmation-vi-mobile-cf51f91.png)

The current dev OpenAPI was fetched without cache at `2026-12-15T04:59:09Z` from <https://dev-api.signapse.cloud/v3/api-docs>, producer revision `d6b2df5803fe1584189bac2bfa8a47c44b1ea134`. It still requires `workspace:create` and `watchlist:create` plus a UUID `requestId` and `{ name, assetIds }` for create; success and workspace listing require `id`, `name` and `currentWorkspace`. Rename remains `PUT /me/workspaces/{id}` with `workspace:update`. `GET /watchlists` remains scoped to the current workspace; QA uses the accepted sequence in Jira comment 12553 to verify B's saved list after a separate selection.

Local verification on this candidate: focused Vitest passed (3 files, 65 tests); typecheck, build and the contract guard passed (99 operations); Prettier and `git diff --check` passed. The normal `pnpm lint` also scanned pre-existing untracked `.scratch` review fixtures and reported their fixture errors. ESLint excluding `.scratch/**` and `.review-*/**` passed with 0 errors and 10 warnings in unchanged tracked files. The final PR `Verify / check` runs on a clean checkout and remains required for handoff.

## Implement review follow-up — 2026-12-15

Code candidate [`0c46e9dd33574acfbaba6aa544e959ebcb7f71a3`](https://github.com/signapse-group/signapse-ui/commit/0c46e9dd33574acfbaba6aa544e959ebcb7f71a3) addresses the latest PR review findings:

- Additional-workspace create reconciliation trusts the successful atomic create transaction for the initial asset set. It still confirms the workspace ID, name and current state, but a later watchlist edit cannot turn a committed create into an uncertain result. Lost-response recovery still replays the same request UUID and payload.
- Rename transport and unexpected failures return the localized workspace update message. A rejected server-action call uses the same fallback; the dialog and entered name stay open.

The dev OpenAPI was fetched without cache at 2026-12-15 06:51 UTC from <https://dev-api.signapse.cloud/v3/api-docs>, producer revision `39f8a52119fb6442277fc0044d9a8f2bedf0369f`. `POST /me/workspaces` requires `workspace:create`, `watchlist:create`, a UUID `requestId`, and `{ name, assetIds }`; the API atomically saves the workspace and initial watchlist, and an equivalent replay returns the same workspace without overriding a later selection. `WorkspaceResponse` requires `id`, `name` and `currentWorkspace`. `GET /me/workspaces` requires `workspace:read`; `PUT /me/workspaces/{id}` requires `workspace:update` and returns the saved workspace. `GET /watchlists` requires `watchlist:read` and reads only the current workspace.

Local verification on this code candidate: focused Vitest passed (3 files, 67 tests); targeted ESLint, `pnpm typecheck`, `pnpm build`, and `pnpm test:contract` (99 operations) passed; Prettier and `git diff --check` passed. This follow-up changes reconciliation and error feedback only, so the existing layout comparisons above remain applicable. Current-head GitHub and both Vercel Preview checks are recorded in PR #241. QA retains the assigned manual dev checks under SIGN-400 and SIGN-403.
