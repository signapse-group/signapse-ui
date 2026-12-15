# API consumer standards

Use the assigned Subtask and its dependencies or the accepted local request to set scope. The coordinator owns cross-repository acceptance.

## Authority and lookup

Jira owns accepted requirements. The producer's [published OpenAPI](https://dev-api.signapse.cloud/v3/api-docs) owns HTTP schemas and behavior, including SSE. Use the producer's canonical reference for other protocols.

Fetch the current contract for the actual target environment before concluding API design/integration readiness, on resume and before handoff. Record URL, environment, fetch time and available producer revision/version evidence. Use producer build metadata and deployment evidence to establish revision identity; `info.version` alone does not prove a Git revision. Unpublished API changes remain proposals.

Read the affected operations' schemas, statuses, auth and descriptions. Resolve scope, permitted filters, defaults, missing values, failure cases and concurrency against the producer contract and accepted requirements.

Trace contract impact through schemas, actions, permissions and UI callers. Validate untrusted payloads at the boundary. For direct streaming and pass-through requests, use shared backend auth headers and preserve cancellation, media type and appropriate cache behavior.

Keep Clerk tokens, backend authorization headers and secrets on the server. Build client-facing headers from an allowlist and map upstream failures to safe, localized messages.

### List queries

- Define query types beside the feature. Use `PageQuery` and `buildPageParams` for zero-based API paging and repeated `sort=field,direction`. Use `KeywordPageQuery` and `buildKeywordParams` only where OpenAPI publishes `q`. Reset the UI to the first page when search or filters change.
- Send only the operation's declared keys. Select them explicitly in the action, including when a caller supplies extra URL or object properties. Keep exact matches such as `email`, `sourceName` and `assetId` separate from keyword search. The server chooses searchable fields and enforces scope.
- Use plain keys in URL state and `URLSearchParams` for encoding. Trim keywords, omit blank keywords and preserve literal punctuation. Never send `$filter`, even empty, or build field/operator expressions. See the [producer migration table](https://github.com/signapse-group/signapse/pull/303).
- Translate date controls into inclusive `From` and exclusive `Before` instants with an offset. Use UTC+07:00 for calendar days and the browser's IANA zone for news, including daylight-saving transitions.
- Test the outgoing request at the authenticated fetch boundary, including absent parameters, repeated sorts and values with punctuation. Keep fixtures aligned with the operation's matching rules and permission checks.

## Dependencies and discrepancies

For a new or changed API, confirm both the producer handoff and the published revision in the target environment before dependent integration. For unchanged APIs, check the contract needed by the affected feature.

Record the specific operation, expected basis, observation and affected integration. Route an incomplete or incorrect producer handoff as a dependency and refer unsettled business rules to the coordinator. Apply the [blocker rules](../CONTRIBUTING.md#blockers-and-resume) to the affected output and continue independent work.

For an accepted breaking change on dev, BE deploys and publishes OpenAPI before producer handoff and FE integration. Record the pending integration and affected consumer during the transition.

### Topics and dashboard permissions

On 2026-12-10 at 12:34 UTC, dev OpenAPI identified producer revision `abbcf5bfc2b42e0fcad1dfeef856885dcc13921d`. Dashboard summary requires `workspace:read`; each metric declares its additional permissions on `GET /dashboard/summary`. This closes the earlier pending dashboard permission question for that operation. Topics still has no published operation or `topic:*` entry in the producer's permission keys. BE owns publication of that contract if Topics integration is requested. [Dev OpenAPI](https://dev-api.signapse.cloud/v3/api-docs) · [Dashboard controller](https://github.com/dgminhtam/signapse/blob/abbcf5bfc2b42e0fcad1dfeef856885dcc13921d/src/main/java/com/signapse/dashboard/controller/DashboardSummaryController.java) · [Permission keys](https://github.com/dgminhtam/signapse/blob/abbcf5bfc2b42e0fcad1dfeef856885dcc13921d/src/main/java/com/signapse/role/constant/PermissionKeys.java)

## Contract lookup and feature acceptance

Use focused consumer tests under [test ownership and selection](../CONTRIBUTING.md#test-ownership-and-selection). Use a fixture HTTP check when SSR behavior needs verification. QA or the coordinator owns live feature acceptance. The FE handoff identifies any missing schemas, permission semantics or publication evidence.

## Verification and evidence

Link the contract source, fetch time, producer revision, consumer candidate and evidence for schema, semantics, authorization and integration. Identify each unresolved gap and its owner. Preserve previous evidence when a contract revision invalidates affected checks.
