# SIGN-650 Sidebar navigation evidence

## Design reference

The accepted transition reference is [SIGN-114](https://signapse-group.atlassian.net/browse/SIGN-114), attachment **10000**, `SIGN-114-contact-requests-desktop-1440.png` (1440×1024). Jira confirms the attachment ID and filename; it was visually compared with the local Roles renders. The current Roles loading state uses the existing three-column table layout. See [`DESIGN.md`](../../DESIGN.md) for the App Shell, List Table Surface, Loading and Result States, Responsive Contract, and Accessibility rules.

Pen Desktop MCP is unavailable in this environment. The design check used the accepted Jira image and the local FE design contract.

## Current candidate renders

These images were captured from the local app with the P0 fixture server, Vietnamese locale, and dark theme. The browser opened Overview, expanded **Người dùng & phân quyền**, then activated **Vai trò & phân quyền** while fixture `GET /roles` was delayed. The destination URL and frame appeared with a table-shaped skeleton and the Roles sidebar link as the only `aria-current="page"` item. The desktop run activated the destination link with Enter and verified focus on `#main-content`. Releasing the fixture replaced the skeleton with the fixture role rows. The mobile run verified that the sidebar drawer closed and focus moved to the destination frame.

| Render                                                        | Viewport and state                                                    |
| ------------------------------------------------------------- | --------------------------------------------------------------------- |
| [Roles loading, desktop](roles-loading-desktop-1440-dark.png) | 1440×1024; expanded sidebar; delayed fixture; destination focused     |
| [Roles loaded, desktop](roles-loaded-desktop-1440-dark.png)   | 1440×1024; fixture rows shown after loading                           |
| [Roles loading, mobile](roles-loading-mobile-390-dark.png)    | 390×844; drawer closed after destination activation; skeleton visible |

This is a local render of the selected `/roles` route, not full browser acceptance or a deployed Preview. No live API was used.

## Permission-filtered destination inventory

This inventory follows the current `createSiteConfig` navigation and route links. `/` is the Overview destination and the logo target; `/dashboard` is not a current sidebar route. Coordinator should use the destinations actually visible for the test account's permissions.

| Destination                | Path                      |
| -------------------------- | ------------------------- |
| Overview                   | `/`                       |
| Graph View                 | `/graph-view`             |
| Market Charts              | `/market-charts`          |
| News Articles              | `/news-articles`          |
| News Outlets               | `/news-outlets`           |
| Blogs                      | `/blogs`                  |
| Events                     | `/events`                 |
| Economic Calendar          | `/economic-calendar`      |
| AI Provider Configurations | `/ai-provider-configs`    |
| AI Task Configurations     | `/ai-task-configurations` |
| System Prompts             | `/system-prompts`         |
| Cronjobs                   | `/cronjobs`               |
| Telegram                   | `/telegram`               |
| Email Delivery             | `/email-delivery`         |
| Users                      | `/users`                  |
| Roles and Permissions      | `/roles`                  |
| Feedback Submissions       | `/feedback-submissions`   |
| Contact Requests           | `/contact-requests`       |

Footer and brand destinations to include in acceptance:

| Link             | Path        |
| ---------------- | ----------- |
| Signapse logo    | `/`         |
| Account          | `/account`  |
| Feedback History | `/feedback` |

## Coordinator browser handoff

The coordinator owns browser acceptance on the merged revision deployed to `https://dev-dashboard.signapse.cloud`. Starting from another page, check each permission-visible destination above, including nested links, then the logo and footer links. Cover click, tap, keyboard activation, focus, Back/Forward, expanded and collapsed sidebar, mobile navigation, and Contact Requests regression. On a delayed `/roles` response, record the URL, top progress bar, destination frame, active link with `aria-current`, skeleton, and loaded result. Check relevant empty, error, and denied states. Attach results and browser evidence to the revision tested.

The local render covers only the nested Roles loading-to-success path. It does not replace those browser checks or claim current Preview/production behavior.
