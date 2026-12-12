# Signapse UI

![Signapse Logo](public/images/signapse_logo_light.svg)

A modern Next.js application with shadcn/ui, featuring real-time market data visualization and analysis tools.

This repository serves the authenticated Signapse dashboard. The marketing landing
and public articles are maintained and deployed in a separate repository.

## Assigned Execution

Jira [Signapse](https://signapse-group.atlassian.net/) project `SIGN` holds assigned
contracts and lifecycle state. [Planning's execution workflow](https://github.com/signapse-group/signapse-planing/blob/main/workflow/project-execution-workflow.md)
defines hierarchy, routing and human acceptance. The Symphony runtime profile routes
native Subtasks with `route-frontend`. GitHub hosts code, PRs and CI.

[WORKFLOW.md](WORKFLOW.md) is the prompt for assigned phases. Symphony reads it from
the task checkout.
[CONTRIBUTING.md](CONTRIBUTING.md) owns shared implementation, verification and review
standards. Symphony selects the Survey, Implement and Review skills under `.agents/skills`.

Configuration changes require operator verification before activation: confirm
the installed Symphony revision, worker credentials/tools and a separate FE
workspace root; drain the previous worker, reconcile existing work and verify a
coordinator-authorized canary assigned after preparation and Symphony deployment.
See [CI/Vercel prerequisites](docs/delivery.md#ci-and-vercel-setup) and the
[current planning cutover](https://github.com/signapse-group/signapse-planing/blob/main/workflow/project-execution-workflow.md#preflight-và-cutover-fe-và-landing).

## Local Development

Use `pnpm install --frozen-lockfile` and `pnpm dev`. See [package.json](package.json) for the available scripts.

Copy `.env.example` to the ignored `.env.local` and supply your backend URL and Clerk keys, or use
your operator-provided application environment file. Real configuration and test accounts belong
outside Git. Next.js reads `.env.local`; standalone test runners require explicit loading.

Set `SIGNAPSE_AUTH_MODE=disabled` when developing against a local backend with auth disabled.
