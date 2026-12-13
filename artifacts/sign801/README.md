# SIGN-801 render evidence

These local component renders use a representative `ECONOMIC_CALENDAR_ALERT` setting in the dark theme: workspace `Research`, active destination `Operations`, output language `English`, and saved timezone `Asia/Ho_Chi_Minh`.

| Frame             | Locale     | Image                                    |
| ----------------- | ---------- | ---------------------------------------- |
| Wide, 1520×1024   | Vietnamese | [wide-dark.png](wide-dark.png)           |
| Compact, 1024×768 | Vietnamese | [compact-dark.png](compact-dark.png)     |
| Mobile, 390×844   | Vietnamese | [mobile-dark.png](mobile-dark.png)       |
| Mobile, 390×844   | English    | [mobile-en-dark.png](mobile-en-dark.png) |

The field follows Output language. At wide width the route controls fit three columns; at compact width the timezone field flows to the next row; mobile uses one column in destination, language, timezone order. The captured viewport showed no horizontal overflow. Browser zoom was 100%.

The accepted design references are SIGN-32 Wide 10308, Compact 10312, and Mobile 10309. The temporary fixture route was removed after capture. A local request to the authenticated dashboard shell could not load `/me/workspaces` (401), so these images omit its header and sidebar. Review the PR Preview with the accepted references for the full dashboard shell. QA still owns real-flow, 360px, and 200% zoom checks.
