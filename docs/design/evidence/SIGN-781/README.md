# SIGN-781 candidate and chart render evidence

The visual references are the three approved PNG attachments on [SIGN-121](https://signapse-group.atlassian.net/browse/SIGN-121): 10294 `SIGN-121-Market-Chart-Wide-20261120.png` (1520×1024), 10295 `SIGN-121-Market-Chart-Compact-20261120.png` (1024×768), and 10296 `SIGN-121-Market-Chart-Mobile-20261120.png` (390×844). The screenshots below compare the chat panel to those chart references.

These captures use the SIGN-781 assistant component fixture and the production CSS from the local build at 100% zoom. The chart background is the approved reference PNG for each viewport. They show the two-candidate state and the state after selecting B, in dark and light themes. The selected state keeps B selected after another drawing is saved, leaves the candidate result in the conversation, and retains the composer draft. The current app uses the existing mobile full-screen assistant mode: it covers the chart while open and keeps the chart symbol and timeframe visible in the conversation.

| Viewport | Candidates, dark | Candidates, light | B selected, dark | B selected, light |
| --- | --- | --- | --- | --- |
| Wide 1520×1024 | [PNG](wide-candidates-dark.png) | [PNG](wide-candidates-light.png) | [PNG](wide-selected-dark.png) | [PNG](wide-selected-light.png) |
| Compact 1024×768 | [PNG](compact-candidates-dark.png) | [PNG](compact-candidates-light.png) | [PNG](compact-selected-dark.png) | [PNG](compact-selected-light.png) |
| Mobile 390×844 | [PNG](mobile-candidates-dark.png) | [PNG](mobile-candidates-light.png) | [PNG](mobile-selected-dark.png) | [PNG](mobile-selected-light.png) |

The current dev OpenAPI document was fetched on 2026-12-07 at 14:03 UTC from `https://dev-api.signapse.cloud/v3/api-docs`; it returned build revision `a54a546d92c2b60b8e23c1fe642bda32f8c6b69f`. The checked contract includes asynchronous turn creation, progress and drawing result SSE events, and the current-turn snapshot. This is fixture-backed component render evidence, not a live transport or two-session result. QA owns the real two-session flow under SIGN-783.
