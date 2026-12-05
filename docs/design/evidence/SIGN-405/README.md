# SIGN-405 asset catalog render

## Reference

- The live attachment list for [SIGN-38](https://signapse-group.atlassian.net/browse/SIGN-38) is empty; there is no approved screen PNG for this flow.
- The accepted UI direction in [SIGN-405 comment 12291](https://signapse-group.atlassian.net/browse/SIGN-405?focusedCommentId=12291) places the read-only lookup in the shared Dashboard Overview and reuses the asset search and identification pattern. No route is added.
- The render follows the repository's [UI design system](../../DESIGN.md) and [Dashboard layout](../../DASHBOARD.md).

## Candidate render

[Wide, light, English, 1520×1024](asset-catalog-lookup-wide-light-en-1520x1024.png)

- Captured 2026-12-05 07:12:36 UTC from the UI at `c7607aab350fae9a6348c3bcea622356a6380128` using synthetic fixture data.
- The viewport has an expanded sidebar, no current workspace, `asset:read` and `workspace:read`, and no watchlist permissions. The search query is `Gold`; the result uses a deliberately long synthetic name.
- The render shows the catalog before the workspace chooser. The name, symbol, type, and canonical ID remain visible; the long name can wrap. The catalog result has no selection or mutation control, and the chooser remains visible in this wide view.
- The component tests cover VI/EN labels and denied copy, plus loading/search, no-match, API-error/retry, stale-response, and focus/keyboard behavior. This image only records the populated no-workspace view. Compact, mobile, and dark-theme renders were not captured; QA owns browser acceptance.

The follow-up candidate leaves the rendered UI sources unchanged; it only replaces the test's fixed delay with an observable-result wait and adds this evidence.
