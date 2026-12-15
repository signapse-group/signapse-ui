# CI and Vercel reference

This reference owns CI/Vercel integration facts, operator setup and verifier behavior. Assigned phase permissions, merge, delivery recovery and handoff enter through [WORKFLOW.md](../WORKFLOW.md). Shared check standards are in [CONTRIBUTING.md](../CONTRIBUTING.md#verification). The Vercel project `signapse-ui` tracks `dev` for `dev-dashboard.signapse.cloud`. The project `signapse-prod` tracks `main` for `dashboard.signapse.cloud` and uses production Clerk and API inputs.

## CI and Vercel setup

Feature and fix PRs target `dev` for direct requests and Symphony assignments. Use the production release process below for PRs into `main`.

See [Verify](../.github/workflows/verify.yml) and [vercel.json](../vercel.json) for build configuration. Deployment confirmation runs in the reviewer's workspace under the [Review skill](../.agents/skills/code-review/SKILL.md#verify-the-delivered-build).

Before publication/cutover the operator verifies:
- Correct canonical repo/project/dev, Node 24.x, frozen pnpm install, `pnpm build`, existing dev Clerk/API inputs and automatic assignment of `dev-dashboard.signapse.cloud`.
- GitHub requires PRs, `check` and the observed Vercel Preview check, with correct providers/head.
- Vercel Deployment Checks gates publication on `check` only. Remove any stale requirement for the retired `deployment` job.
- Competing CLI deploy jobs/hooks are removed. Hosting settings are saved and read back; unused deployment secrets may be removed by their owner.

Without the hosting check, Vercel may publish before dev CI succeeds. Local YAML cannot enforce hosting settings. Domain configuration is an operator setup responsibility, not a per-ticket website gate. Keep current domain, environment variables and deployment protection as dev inputs; production provisioning and promotion to main need a separate coordinator release decision.

## Production release pull requests

Before opening a release pull request, fetch `origin/main` and `origin/dev`. If `main` has commits missing from `dev`, integrate them into `dev` through its required checks and verify that `dev` contains the current `main` tip. Open the release pull request from `dev` into `main` with the title `Release MMDDYYYY`, using the intended release date. For November 9, 2026, use `Release 11092026`.

## Confirm live dev revision

After merge, the reviewer runs `pnpm verify:deploy <full-merge-sha>` in the FE workspace. Node 24 and authenticated `gh` need repository contents/actions read access. Set `SIGNAPSE_UI_VERCEL_ENV` to the absolute private dotenv file containing `VERCEL_AUTOMATION_BYPASS_SECRET`; parse it as data, never source it. Do not put this secret in Next.js env files, command arguments, logs or Git. Without the file, the verifier attempts the request without bypass.

On the provisioned Symphony host use `/opt/apps/symphony/runtime/run-fe-deploy "$PWD" "$MERGE_SHA"`. The wrapper supplies the private file path and invokes the workspace verifier. Local PowerShell can set `$env:SIGNAPSE_UI_VERCEL_ENV` to the operator's private input then run the same pnpm command.

The [verifier](../scripts/verify-deploy.mjs) and its [tests](../scripts/verify-deploy.test.mjs) own the revision and CI checks. Use the [Review skill's saved deadline](../.agents/skills/code-review/SKILL.md#verify-the-delivered-build) across resumes. Save the result and quality-run link in existing PR or delivery evidence.

This confirms the build served by the dev domain at that time. It does not certify login, feature behavior or later rollbacks; owner/QA acceptance remains separate. Vercel still performs Git builds; deployment-status records alone are not the completion gate.

## Worker activation

After publication, operator drains FE, updates its service checkout to dev, preserves host-specific workflow overrides, updates policy refs in reused workspaces and starts a fresh session under the existing adoption procedure. Keep task branches/output/status and the existing local browser wrapper/lock for focused tests. Reload does not replace an active session's context; source changes alone do not prove adoption or authorize canary.

The current Symphony dashboard's Update workflow button accepts only a clean main checkout. For this dev checkout use the operator rollout procedure; do not promote dev to main or remove host overrides to make that button work. No Symphony binary change is required for the branch migration.
