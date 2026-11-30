# SIGN-715 Signal Engine routing evidence

## Implement follow-up — 2026-11-30

- The [review of `2e533b15`](https://github.com/signapse-group/signapse-ui/pull/169#issuecomment-7278995187) returned four findings. Runtime correction `a8609bc4` makes the routing summary unverified while the Signal Engine row is unverified, distinguishes an unreadable destination list from a known inactive group, and provides localized group/bot recovery guidance for the documented 400 rejection while preserving confirmed selections. The state used by the summary is scoped to the workspace. These corrections do **not** resolve the uncertain-write race below.
- **Blocking AC2: an unknown PUT cannot yet be safely reconciled.** A temporary component regression simulated an unknown PUT response followed by a scoped GET returning the old disabled setting; the test failed because retry restored the disabled switch before the original PUT's eventual outcome was established. The temporary test was removed after recording the failure; it must pass once the producer supplies a reliable reconciliation mechanism. The current retry and its earlier evidence below must not be treated as proof that the update finished.
- The [dev OpenAPI](https://dev-api.signapse.cloud/v3/api-docs), fetched 2026-11-30 12:52 UTC, reports `x-build-revision` `2d3a1198647fb98f2ef3ac4b8f6b6c3c48219ce2`, matching the successful [producer Deploy](https://github.com/dgminhtam/signapse/actions/runs/46373358455). It documents neither a terminal operation status nor another guarantee that a timed-out or interrupted PUT can no longer apply. At that revision, the [producer service](https://github.com/dgminhtam/signapse/blob/2d3a1198647fb98f2ef3ac4b8f6b6c3c48219ce2/src/main/java/com/signapse/telegram/service/impl/TelegramFeatureSettingServiceImpl.java) reads settings in a read-only transaction without taking the workspace lock used by updates. A matching GET can therefore precede the PUT's commit; waiting, repeated reads or browser storage alone cannot establish completion.
- **Producer owner action:** publish and hand off a supported way to determine a particular update's terminal outcome, or an equivalent ordering/idempotency guarantee that prevents a late original request from overwriting subsequent decisions, including after refresh. FE must then integrate that contract and verify the delayed-commit, reload, rejection and workspace-isolation cases before review. The coordinator owns routing that dependency; the completed SIGN-714 record is not reopened here.
- The branch was merged with `origin/dev` `979d9cc46d7765b97641979f69779aac44c5e93f` at merge commit `8e4a65e09bb25bf9423c91c97668c5f6c0f21483`. The sole conflict in `tests/api/telegram-action.test.ts` retained both the Signal Engine coverage and [PR #190](https://github.com/signapse-group/signapse-ui/pull/190)'s nullable private-chat-title cases. Seven focused permission, page, transport, language/action, configuration and schedule suites passed **222 tests**; typecheck, scoped ESLint, `pnpm build` and `pnpm test:contract` (92 fixture operations) passed. These checks do not prove live behavior or resolve the producer gap.
- Approved PNGs 10325 and 10327 were reopened from the coordinator-confirmed copies and their hashes matched the earlier record. No current-candidate render is available: this server has no browser and the prior Preview redirected to Vercel SSO. The previously listed responsive, theme, sidebar, keyboard and focus observations remain for QA SIGN-717. The authorized Pen Desktop MCP is unavailable on this server; no Pen operation was attempted.

## Readback boundary — 2026-11-30

- Runtime candidate `6dac2f5a92339e973811c61f580dcb254b0ae3a3` validates the workspace ID and feature key at the server-action boundary before interpolating GET filters. This matters because the uncertain-outcome retry now calls that action from the client. The focused permission, page, transport, action and component suites passed **203 tests**, including malformed-filter rejection; typecheck, scoped ESLint and build passed. The preceding design comparison and fixture-contract results remain applicable.

## Review corrections — 2026-11-30

- Runtime candidate: `74051d575ef936d226a3d0bc7d763c2293f97a11`; the subsequent evidence commit is part of the same PR. The [independent review](https://github.com/signapse-group/signapse-ui/pull/169#issuecomment-7278066654) returned the preceding candidate to Implement for three findings.
- A documented rejection (400, 401, 403, 404 or 409) keeps the confirmed controls and reports the error. A lost action response, timeout or other uncertain PUT result hides the old controls and reports that the change may have been saved. Retry performs a scoped GET, rejects incomplete, duplicate or foreign-workspace results, and waits for matching displayed data before restoring controls and focus. An empty result is accepted for an initial route. This is a local fixture check, not proof of live server behavior.
- The catalog remains selectable as published. Samples are shown only for a verified `vi` or `en` output language; an unknown default or unsupported ISO displays an explicit unavailable state instead of a sample in the wrong language. The coordinator confirmed the enabled dev catalog as `en` and `vi` in [comment 12009](https://signapse-group.atlassian.net/browse/SIGN-715?focusedCommentId=12009). **Content/product owner action:** decide and supply approved Buy/Sell translations before another ISO is enabled; until then its preview is unavailable and AC3 cannot be claimed for that ISO. This does not establish future catalog coverage.
- The focused suites for permissions, workspace loading, authenticated transport, language/Telegram actions and configuration passed **202 tests**. They cover assignment → language → enable → scoped readback in two workspaces, successful disable of an unavailable destination preserving selections, explicit rejection, lost response after a simulated commit, failed/foreign readback, unknown and unsupported preview language, and keyboard/focus. `pnpm typecheck`, scoped ESLint, `pnpm build`, `pnpm test:contract` (88 fixture operations) and `git diff --check` passed. Test doubles simulate the producer; QA owns live authorization, persistence and feature checks.
- [Dev OpenAPI](https://dev-api.signapse.cloud/v3/api-docs) was rechecked at 2026-11-30 12:26 UTC, reporting producer revision `2d3a1198647fb98f2ef3ac4b8f6b6c3c48219ce2`, unchanged from the previously recorded [Deploy](https://github.com/dgminhtam/signapse/actions/runs/46373358455). The published route-specific permissions, workspace filters, sparse updates, eligibility and rejection semantics remain the basis for the checks.
- Approved [routing 10325](signal-engine-approved-routing.png) and [preview v2 10327](signal-engine-approved-preview-v2.png) were reopened from the coordinator-confirmed copies and their SHA-256 values matched the records below. A render of this candidate is unavailable in this environment: no local browser is installed, and the preceding Preview redirected to Vercel SSO. No visual, responsive or live-feature pass is claimed. QA SIGN-717 should perform the viewport/theme/sidebar/focus checks below, including the uncertain-save, retry and unavailable-language states. The authorized Pen Desktop MCP is unavailable on this server; no Pen operation was attempted.

## Resume — 2026-11-30

- Runtime candidate: `9b9028a33f3ae5267735ec4dc0470d1d0103883c`, on `codex/SIGN-715-signal-engine-routing`. A later evidence-only commit may be the PR head.
- Approved [SIGN-713](https://signapse-group.atlassian.net/browse/SIGN-713) references were opened from the coordinator's verified copies: [routing, attachment 10325](signal-engine-approved-routing.png) (SHA-256 `f4444a7c8454f7845211daccf38bd7d152641aa410c7fcdf56ffe05e517832e8`) and [preview v2, attachment 10327](signal-engine-approved-preview-v2.png) (SHA-256 `bcfe119d6bfb61c384f7f5d51df4d365322b4776aa3b3dbfe31afdcc313c83f9`). The Jira attachment download connector remains unavailable; the coordinator confirmed the copies and hashes in [comment 12009](https://signapse-group.atlassian.net/browse/SIGN-715?focusedCommentId=12009).
- The same coordinator comment confirms that the enabled dev language catalog contained `en` and `vi`; both have preview translations. A future catalog change needs corresponding sample translations.
- [Dev OpenAPI](https://dev-api.signapse.cloud/v3/api-docs) was fetched 2026-11-30 11:28 UTC with `x-build-revision` `2d3a1198647fb98f2ef3ac4b8f6b6c3c48219ce2`, matching the successful [backend Deploy run](https://github.com/dgminhtam/signapse/actions/runs/46373358455). GET/PUT `/telegram/feature-settings`, GET `/telegram/destinations`, and GET `/languages` retain the relevant permission, workspace, nullable readback, sparse update, eligibility, error and catalog rules. Producer delivery of the original API was recorded in [SIGN-714 comment 11992](https://signapse-group.atlassian.net/browse/SIGN-714?focusedCommentId=11992).
- When no route language is saved, the preview uses the saved Telegram preference or requests the catalog with a blank `Accept-Language` to obtain the producer's system default. The normal catalog request still localizes language names to the app locale. If the default lookup fails, the preview identifies the language as unverified and explicit language choices remain available. A valid `/me` workspace summary also remains usable when the workspace list fails.

### Design comparison and QA handoff

The source PNGs show the route title, preview and switch above the destination/language fields, and a dialog with two vertically stacked message samples. The runtime candidate adjusts the existing Feature routing composition to that hierarchy, uses the approved sample structure, and shows the saved group and output language in the dialog. Adaptations use local Base UI wrappers, localized English/Vietnamese copy, semantic theme colors and container-based reflow. The destination clear action follows the approved control and sends an atomic clear/disable while preserving language. Source comparison established these intended changes; it did not verify their rendered appearance.

The prior candidate Preview (`f85e94a874102f0d58f5521ac7541031e21b7c95`) returned HTTP 302 to Vercel SSO for `/vi/telegram` on 2026-11-30. No current-candidate PNG or visual comparison was available in this session. The shared browser automation runner and native zoom checks belong to QA under the current FE verification rules. The authorized Pen Desktop MCP is unavailable on this server; no Pen operation was attempted.

QA **SIGN-717** should capture and compare the delivered candidate against both PNGs in light and dark themes: row and open modal at 390×844 with mobile navigation closed, 1024×768 with collapsed sidebar, and 1520×1024 with expanded sidebar; check affected transitions at 767/768 and 1439/1440 CSS px, 360px mobile, and native 200% zoom. Exercise first-use, selected and unavailable group, pending/error/readback, both output languages, open/close/focus restoration, resize while open, and no page overflow. Expected: controls remain reachable, saved values survive rejection/disable, and the two correctly localized samples remain readable. QA owns live authorization, persistence and feature checks after delivery.

### Local checks

- Focused permissions, workspace loader, transport, language action, Telegram action and configuration suites: **185 tests passed**, including workspace fallback, system default language, group clear/rejection, keyboard opening/dismissal and dialog focus restoration.
- `pnpm typecheck`, scoped ESLint, `pnpm build`, `pnpm test:contract` (88 fixture operations) and `git diff --check`: passed. These checks do not establish live API behavior or visual conformance.

## Previous attempt — 2026-11-28

The following records the earlier candidate and its then-unresolved inputs; the coordinator's later resolution and current handoff are above.

### Candidate and sources

- Repository: `signapse-group/signapse-ui`
- Branch: `codex/SIGN-715-signal-engine-routing`
- Base: `origin/dev` at `335c9601d7ff114fa5b039a740e5b9f3f9012d65`
- Requirement and approved design source: [SIGN-713](https://signapse-group.atlassian.net/browse/SIGN-713), attachment 10325 `signal-engine-approved-routing.png` and attachment 10327 `signal-engine-approved-preview-v2.png`.
- Responsive contract: `docs/design/DESIGN.md#responsive-contract`.
- Published producer contract: [dev OpenAPI](https://dev-api.signapse.cloud/v3/api-docs), OpenAPI 3.1.0, build revision `c17dbc55644db1b154dd0cb9edc9115ab5f3a6fa` (fetched 2026-11-28 UTC).

### Design and render observation

The approved PNGs could not be opened in this session. The Jira attachment content request returned HTTP 403, and the authorized `downloadJiraIssueAttachment` connector is not available here. The local approved Pen Desktop MCP is also unavailable on this server; no Pen operation was run. This leaves the required comparison against attachments 10325 and 10327 unresolved.

No current-candidate render was captured. This checkout has no browser executable or Playwright/Puppeteer/render script, and no Preview candidate existed during the local implementation pass. Existing SIGN-392 Telegram routing captures are prior-candidate evidence for shared route controls only; they do not show Signal Engine or its preview modal and are not claimed as current evidence.

The active language set also remains unverified. An unauthenticated `GET /languages` returned 401; this session has no authenticated workspace context. The app dictionaries currently provide preview content for `vi` and `en`, with an app-locale fallback for other ISO codes. The coordinator should confirm the enabled codes or provide a supported authenticated context before AC3 is claimed for every selectable language.

The missing observation is the Signal Engine row and stacked Buy/Sell preview compared with the two approved PNGs, including 390×844, 1024×768, 1520×1024, 767/768 and 1439/1440 CSS px, light and dark themes, sidebar mode, mobile 360px, browser zoom 200%, and dialog focus/close behavior. The local Responsive Contract defines the expected reflow and no-overflow behavior. The coordinator must restore access to the approved PNGs and confirm the active language set; after that, FE can capture and compare the current candidate. QA retains live feature acceptance.

### Local behavior checks

- `pnpm exec vitest run tests/core/telegram-permissions.test.ts tests/api/telegram-action.test.ts tests/components/telegram-configuration.component.test.tsx` — passed (162 tests).
- `pnpm typecheck` — passed.
- `pnpm build` — passed; Next.js compiled, typechecked and generated all 55 static pages.
- Scoped ESLint for the changed TypeScript files — passed.
- `pnpm test:contract` — passed; fixture consistency for 88 OpenAPI operations.
- `git diff --check` — passed.

These checks cover permission gating, workspace scoping, sparse save/readback, disabled state preservation on rejection, eligible group filtering for group destinations, `vi`/`en` static samples, modal focus restoration and initial disabled/unassigned state. They do not establish rendered visual comparison, other enabled language codes, live authorization, live persistence, CI or Preview build status.
