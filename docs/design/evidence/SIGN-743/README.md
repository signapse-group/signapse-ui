# SIGN-743 drawing conflict render evidence

These candidate renders address the outstanding UI design review request on PR #211. The conflict is open over a chart with a saved emerald trend line and an unsaved rose version, each with two anchors.

The approved references were downloaded from the live Jira attachment list on 2026-12-03 and opened for comparison: [SIGN-461](https://signapse-group.atlassian.net/browse/SIGN-461), attachment 10187 (`SIGN-461-Drawing.png`), and [SIGN-121](https://signapse-group.atlassian.net/browse/SIGN-121), attachments 10294–10296 (`SIGN-121-Market-Chart-{Wide,Compact,Mobile}-20261120.png`).

| Frame             | Render                                                                      | Sidebar   | Browser result                                          |
| ----------------- | --------------------------------------------------------------------------- | --------- | ------------------------------------------------------- |
| Wide, 1520×1024   | [Dark, English](market-chart-drawing-conflict-wide-dark-en-1520x1024.png)   | Expanded  | Page 1520×1024; dialog 768×325 and inside the viewport. |
| Compact, 1024×768 | [Dark, English](market-chart-drawing-conflict-compact-dark-en-1024x768.png) | Collapsed | Page 1024×768; dialog 768×325 and inside the viewport.  |
| Mobile, 390×844   | [Dark, English](market-chart-drawing-conflict-mobile-dark-en-390x844.png)   | Closed    | Page 390×844; dialog 358×619 and inside the viewport.   |

Comparison with the approved layout: the chart controls remain above the plot and the drawing toolbar remains to its left in all three frames. Wide and Compact show the two conflict versions side by side; Mobile stacks the versions and keeps all three resolution actions visible. The document width equals the viewport width in each capture, with no page-level horizontal overflow.

The renders use a temporary local fixture page on current `origin/dev` `0042622e0c6a68d9420815092c9a522811973ded`, dark theme, English, 100% browser zoom and Chromium headless shell at device scale 1. They mount the candidate `MarketChartCanvas`, `MarketChartDrawingToolbar` and `MarketChartDrawingConflictPreview`, plus the shared AlertDialog primitives. The surrounding shell and chart controls are representative fixture composition based on the approved PNGs. Candles and both drawing versions are synthetic; no live feature API was called.

These static renders verify composition and viewport bounds. Browser keyboard/touch behavior, live save/load recovery, dirty-leave routes and delivered-dev acceptance remain with QA/review as recorded in the Jira handoff.
