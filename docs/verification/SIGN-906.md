# Alert UI Foundation · SIGN-906

This is a development-only review of [SIGN-919](https://signapse-group.atlassian.net/browse/SIGN-919), [SIGN-920](https://signapse-group.atlassian.net/browse/SIGN-920) and [SIGN-921](https://signapse-group.atlassian.net/browse/SIGN-921). Use the approved attachment IDs on those issues and the [Market Charts prototype](https://design.signapse.cloud/projects/df03c413-5fc4-4bd9-8d64-9a276b5f187e/conversations/fcae5814-1275-4097-b2d6-996cb73192f6/files/review-signal-scenario.html) referenced as `02da8c9c`. Current Jira decisions take precedence over earlier example labels, limits and counts.

## Shared dev review

Open [Market Charts](https://dev-dashboard.signapse.cloud/en/market-charts) and select the bell beside Calendar. The live workbench keeps its normal market data, workspace, asset, timeframe and drawings. Alert records, limits and delivery events stay in memory. Create from the list uses the selected symbol and chart price. The review does not add fixture assets to the real watchlist or draw fixed sample levels over live prices.

Use `?alertReview=advanced`, `?alertReview=draft-toast` or `?alertReview=history-retries` on a fresh Market Charts page to open a scenario. The preset may use a different sample asset from the chart. Reloading resets changes. For fixed chart overlays and the Telegram settings preview, use the separate review route below.

Sign in at [dev Manager](https://dev-dashboard.signapse.cloud/en/alert-review?state=manager) with Market Charts and Watchlist read access. Use the same states as below. The dev deployment uses normal authentication. Alert data is local on both surfaces. Preview and main builds exclude the fixtures.

## Local review

Run in a separate PowerShell session at the worktree root. Keep the fixture server on loopback.

```powershell
pnpm install --frozen-lockfile
$env:SIGNAPSE_AUTH_MODE = "disabled"
$env:SIGNAPSE_E2E_MODE = "fixture"
pnpm dev --hostname 127.0.0.1 --port 3906
```

Open [Manager](http://127.0.0.1:3906/en/alert-review?state=manager). Replace `en` with `vi`, change the app theme using the header, and replace the value of `state` with one preset below. Use a fresh navigation to reset. The dashboard shell hosts the same chart surface, calendar, canvas and drawing controls as Market Charts. Sample candles and screen positions are illustrative. No sign-in, Alert API, stream or Telegram credentials are required. The review route has both server and client build guards. It is absent from navigation and returns 404 in production.

Only the current review session changes. Reloading or switching workspaces resets its edited rows. Summary presentation is remembered across workspace switches within the page. Choose **US Market Watch** or **Crypto Desk** in the header. Prices and event evidence are independent snapshots. The timezone comes from the browser, following the current FE localization provider. Use a browser set to UTC+7 to compare expiry examples.

## Acceptance map

### SIGN-919

| AC | State and check |
| --- | --- |
| 1 | `closed`, `manager`. Alternate Calendar and the bell. Open Create, cancel and close the panel. |
| 2 | `focus`, `removed`, `watchlist-full`. Filter All Assets and Active, focus ETH, click blank chart or press Esc. Only the pencil edits. Cancel the missing asset prompt to preserve the chart. Manage Watchlist opens the local tracked-assets view. |
| 3 | `loading`, `empty`, `error`, `unavailable`, `permission`, `missing`, `completed`, `paused-cooldown`. Inspect status and reason. |
| 4 | `manager`, `crypto`, `all`. Check 5/5, 3/5 and 10/5 respectively. Filtering keeps workspace totals. |
| 5 | `movement`, `down`, `moves`, `not-match`, `not-fail`, `missing`, `paused`. Compare direction, two close times, percentage, missing values, target and absence of inapplicable metrics. |
| 6 | `edit-triggered` → Save changes → Dismiss or Reactivate. Also use `completed`, `paused-cooldown`, `renew`, `delete` and the pause/resume icons. |
| 7 | Inspect `AlertManager` props, `ChartAlertSlot` and the development guards. |
| 8 | `long`, `all`, `manager`. Resize across 767/768 and 1439/1440. Check compact panels at 360 and 390 and zoom to 200%. |

### SIGN-920

| AC | State and check |
| --- | --- |
| 1 | `create`, `edit`. Change operator and price, enter a custom name, restore automatic naming and add a condition. |
| 2 | Choose Price Level, Price Zone, Price Movement and Candle Close. Check 9/4/3/9 operators and fields. `crosshair` exposes the sample price entry. |
| 3 | `invalid`, `submitting`, `server-error`. Check invalid inputs, loading action and recoverable draft. |
| 4 | `advanced`, `nested`, `not`. Add and remove leaves and groups, change AND/OR and toggle independent NOT. Check five-leaf limit and return to a simple rule. |
| 5 | `not`, `not-unknown`, `waiting`, `missing-preview`, `event-time`, `event-wait`, `event-skipped`, `and-false`, `or-true`. Pending changes to skipped after one second. Editing away from a known snapshot clears its evidence. |
| 6 | `repeated`, `contradictory`, `always`, `always-event`. Distinguish same-group duplication from a duplicate saved alert. |
| 7 | `cooldown`, `edit-paused`, `custom`, `route-off`, `unconfigured`, `telegram`. Check channel preservation and the [Telegram reference](https://design.signapse.cloud/projects/df03c413-5fc4-4bd9-8d64-9a276b5f187e/conversations/fcae5814-1275-4097-b2d6-996cb73192f6/files/view-telegram-integration-and-schedules.html). Only the Price alerts route is editable in the isolated settings preview. |
| 8 | `duplicate` → View existing → Back → Create anyway. `quota` offers Cancel, Save as paused or a one-for-one swap. `quota-over` → Create skips swaps. Check `renew` with a future time and `delete`. |
| 9 | `conflict`, `conflict-mobile`. The other version updates to 99,500 after 500 ms. Check that the draft remains at 97,000 until Reload latest. |
| 10 | Open Pick on chart, cancel the price action, then press Esc again to discard the draft. Check `draft-toast` for retention on notification navigation. |
| 11 | Resize `nested`, `conflict-mobile`, `advanced` with the panel open. Scroll to the channels, open a select, tab through the footer. |

### SIGN-921

| AC | State and check |
| --- | --- |
| 1 | `history`, `history-suppressed`, `history-loading`, `history-empty`, `history-error`, `history-unavailable`. Try all status and asset filters. |
| 2 | `history-event-time`, `history-edited`, `history-deleted`, `history-suppressed`. Open rows to inspect market time, snapshot and reason. |
| 3 | `history-retries`. Inspect channel states and retry timeline including cancellation. |
| 4 | `toast`, `toast-group`. Hover or focus to pause the eight-second timer. Dismiss independently of History. |
| 5 | `draft-toast` → edit name → View details → 16:01 event → Resume draft. `toast-unavailable` has no replacement event. |
| 6 | `missed`, `missed-empty`, `missed-other-device`, `missed-return`, `crypto`. Open the five-event subset, then show all History. Switch workspace and back. |
| 7 | `overview-toast`, `toast-group`, `history-retries`. Check keyboard and mobile scroll. |

## Integration boundaries

- `market-chart-workbench.tsx` exposes the optional `ChartAlertSlot`. The review host controls Calendar and Alert visibility mutually exclusively. `AlertPanel` supplies the header and navigation. `AlertManager` consumes scoped rows, permissions through load state, filters and usage. It emits focus and lifecycle requests. `AlertUsage` is shared with the form.
- `AlertForm` receives a controlled `AlertDraft` and independent create/save callbacks. Keep the original row and version separate until acknowledged. `Conditions`, `ConditionPreview`, `Expiration` and `AlertDialog` are presentation and editing components. The host owns pending/error/conflict states and the draft even while another view is mounted.
- `AlertHistory` takes immutable event snapshots plus a `HistoryTarget`. `AlertNotifications` emits an event ID or a set of missed IDs. Never substitute an alert ID. Mount notifications in the workspace shell for live delivery.
- SIGN-923 should supply price and position to `CrosshairAlertAction` and `AlertPriceBand`, project `priceMarks(rule)` against the active chart and update the draft with `setPickedPrice`. The development view only demonstrates entry, focus and cancellation. Attach real gestures, asset checks, precision and projection separately.
- SIGN-925 should mount a production controller at the chart surface only after permission and workspace checks. Map the published producer contract to the view models, keep advanced editing disabled until SIGN-913, and use authoritative quota, duplicate, error and version responses. The current UI types are not wire schemas. Do not import `review*`, `fixtures` or `telegram-review` into the live controller. The fixture swap, paused save, Preview, retries and history are local examples. No runtime evaluator or transport is included.

## Checks

```powershell
pnpm lint
pnpm typecheck
pnpm exec vitest run alert- market-chart --maxWorkers=2 --minWorkers=1
pnpm build
```

Build in a separate shell without the local fixture variables. Inspect both locale `alert-review.meta` files for 404 and check production chunks for fixture-only names. Screenshots and exported Jira data belong outside the application tree.
