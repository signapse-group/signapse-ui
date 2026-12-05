# SIGN-405 asset catalog render

## Design reference

- The live attachment list for [SIGN-38](https://signapse-group.atlassian.net/browse/SIGN-38) has no approved screen PNG for this flow.
- The accepted direction in [SIGN-405 comment 12291](https://signapse-group.atlassian.net/browse/SIGN-405?focusedCommentId=12291) puts the read-only lookup in Dashboard Overview and reuses the asset search and identity presentation. No route is added.
- The renders follow the repository's [UI design system](../../DESIGN.md) and [Dashboard layout](../../DASHBOARD.md). The PR records the candidate revision used for this comparison.

## Current candidate renders

Captured 2026-12-05 from the local fixture UI with the PR candidate and synthetic asset/workspace data. Every image uses the `Gold` query and the long synthetic name `Synthetic Gold Reference Instrument with a Deliberately Long Display Name`. The result shows the name, symbol (`XAU`), type (`COMMODITY`) and canonical ID (`40501`) without selection or mutation controls.

| Render                                                                             |  Viewport | Theme | Permission/state                                                          | Sidebar   | Capture                                                 |
| ---------------------------------------------------------------------------------- | --------: | ----- | ------------------------------------------------------------------------- | --------- | ------------------------------------------------------- |
| [Asset read only](asset-catalog-lookup-390x844-light-asset-read-only.png)          |   390×844 | Light | `asset:read`; no current workspace, workspace-read, or watchlist rights   | Closed    | Loaded at 1024px, then resized to 390px after hydration |
| [Workspace selection](asset-catalog-lookup-390x844-dark-workspace-selection.png)   |   390×844 | Dark  | `asset:read` + `workspace:read`; no current workspace or watchlist rights | Closed    | Loaded at 1024px, then resized to 390px after hydration |
| [Asset read only](asset-catalog-lookup-1024x768-dark-asset-read-only.png)          |  1024×768 | Dark  | `asset:read`; no current workspace, workspace-read, or watchlist rights   | Collapsed | Direct load                                             |
| [Workspace selection](asset-catalog-lookup-1024x768-light-workspace-selection.png) |  1024×768 | Light | `asset:read` + `workspace:read`; no current workspace or watchlist rights | Collapsed | Direct load                                             |
| [Asset read only](asset-catalog-lookup-1520x1024-light-asset-read-only.png)        | 1520×1024 | Light | `asset:read`; no current workspace, workspace-read, or watchlist rights   | Expanded  | Direct load                                             |
| [Workspace selection](asset-catalog-lookup-1520x1024-dark-workspace-selection.png) | 1520×1024 | Dark  | `asset:read` + `workspace:read`; no current workspace or watchlist rights | Expanded  | Direct load                                             |

The catalog card rendered without axe violations in the populated state; the HTTP 401 alert also had no axe violations. The rendered browser check reported no page errors, development issue badge, or horizontal overflow in these captures. A full-page axe pass also reported `region` violations in the shared Dashboard shell outside the catalog card; those existing page landmarks are outside this contribution.

The shared shell can emit an intermittent development hydration warning on a fresh, direct 390px navigation while its mobile sidebar switches from the server snapshot. The mobile comparison images load at desktop width and resize after hydration to avoid including that development overlay in the layout evidence. This capture does not verify cold mobile hydration; QA should inspect that behavior in its browser acceptance pass.

Component checks cover English and Vietnamese copy, search/loading/results, no-match, 401 authentication recovery, 403 denied, API error/retry, stale responses, and keyboard/focus behavior. The HTTP-boundary check verifies the common name/symbol filter and no workspace or watchlist request parameters. QA owns live feature acceptance.

## Earlier candidate render

[Wide, light, English, 1520×1024](asset-catalog-lookup-wide-light-en-1520x1024.png) is retained as the earlier candidate capture. It predates the final responsive row adjustment and the 401/403 distinction; use the six current candidate renders above for review.
