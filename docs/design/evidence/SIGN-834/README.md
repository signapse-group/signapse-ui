# SIGN-834 SMTP test pending-state comparison

## Reference and candidate

The accepted reference is attachment `smtp.png` (10440) on [SIGN-567](https://signapse-group.atlassian.net/browse/SIGN-567), captured at 1520×1024 in dark mode with a configured SMTP account set to Off. Candidate code is [2f5a3020d8e0fa53807ac5b782ea61603c27f95c](https://github.com/signapse-group/signapse-ui/commit/2f5a3020d8e0fa53807ac5b782ea61603c27f95c), based on `dev` at `07b04607d16985f4233ccd2c2da21d3f01c78933`.

The candidate keeps the approved connection/authentication and sender/status grouping. The existing Test action remains before Save. Its helper now states that the test email goes to the signed-in user's email address and that the current draft is not saved. While pending, the Test button shows the spinner and localized “Sending” label; Save and other form actions are disabled. A polite `role="status"` region announces that state. No recipient field is added.

The screenshots use the production `SmtpConfigurationForm` markup and CSS compiled by `pnpm build`, with synthetic configuration values and a small dashboard-shell fixture. Wide captures use all SMTP permissions to compare the full action row with the approved source. Test-only access and the hidden Save action are covered by the component tests.

The live [development OpenAPI](https://dev-api.signapse.cloud/v3/api-docs) was fetched at 2026-12-15 15:20 UTC, producer revision `68b93785836e2afdefafbc24299f42cbd898f616`. `POST /smtp-configuration/test` requires `smtp-configuration:test`, accepts no recipient property, permits an empty-body 200 on SMTP acceptance, and documents localized transport failures. The FE action sends the current draft without saving or revalidating the route.

## Rendered comparisons

All captures show the configured Off state with a test request pending. Data is synthetic.

| View                                                      | Capture                                                             | Observation                                                                                                                                                                                                  |
| --------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Wide, 1520×1024, dark, English, expanded mock sidebar     | [Pending, wide](pending-off-wide-dark-en-1520x1024.png)             | Matches the reference grouping and action placement. The Test spinner and pending label fit beside Save; recipient and no-save guidance stay below the action row.                                           |
| Compact, 1024×768, dark, English, collapsed mock sidebar  | [Compact viewport](pending-off-compact-dark-en-1024x768.png)        | The connection card reflows to one column within the available content width. The action row is below this viewport.                                                                                         |
| Compact, 1024×1600, dark, English, collapsed mock sidebar | [Compact full view](pending-off-compact-full-dark-en-1024x1600.png) | The full form and pending action row fit at the same CSS width; helper copy wraps without horizontal page overflow. The tall viewport exposes the content below the fold.                                    |
| Effective width, 760×1600, dark, English, no sidebar      | [760px full view](pending-off-effective-760x1600-dark-en.png)       | Cards stack and the action helper wraps beside the pending buttons without horizontal page overflow. The tall viewport exposes the full action row.                                                          |
| Mobile, 390×844, dark, English, no sidebar                | [Mobile viewport](pending-off-mobile-dark-en-390x844.png)           | The page heading and first connection fields fit the narrow viewport. The action row is below this viewport.                                                                                                 |
| Narrow mobile, 360×1800, dark, Vietnamese, no sidebar     | [360px full view](pending-off-narrow-full-dark-vi-360x1800.png)     | The full VI form and pending action row remain within the viewport. The longer recipient guidance wraps naturally; no horizontal page overflow is visible. The tall viewport exposes content below the fold. |

The action placement and card hierarchy remain consistent with the approved PNG. The new copy occupies the existing helper area, and the pending state uses the existing button and spinner. No new UI primitive or layout pattern was introduced.

The authorized Pen Desktop MCP is unavailable on this server; no Pen operation was attempted. The active Jira PNG was downloaded and inspected directly.

## Checks and limits

- Focused Vitest: 4 files, 63 tests passed. Coverage includes unsaved TLS, saved Off/On states, trimmed host/username password reuse, changed identity requiring a password, test-only permission, keyboard activation, pending duplicate blocking, failure retention and localized destination guidance.
- `pnpm exec eslint` on the five changed TS/TSX files: passed.
- `pnpm typecheck`: passed.
- `pnpm build`: passed.
- `API_BASE_URL=https://dev-api.signapse.cloud pnpm test:contract -- --live --scope 'POST /smtp-configuration/test'`: passed against the published OpenAPI revision above.

Vitest mocks the API; no SMTP request or email was sent. The screenshots render the production component in an offline Chromium fixture with synthetic values and a mock shell. They do not prove live permission enforcement, live API behavior, actual screen-reader output, browser zoom at 200%, or deployment. QA retains those manual checks on the delivered dev revision.
