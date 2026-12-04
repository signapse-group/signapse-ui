# SIGN-361 candidate renders

Candidate code: `a8b0a8cd584b27821962b6eb02f88ee8f6bb2fbf`.

Design basis: [SIGN-21](https://signapse-group.atlassian.net/browse/SIGN-21) selects Clerk's default Sign Up UI and Signapse's shared waiting/error pattern. The issue has no attached reference PNG, so the render uses the accepted Clerk component and the repository's `Empty`/`Button` pattern. The protected states return before the dashboard shell, so sidebar mode is not applicable.

Captured locally from the candidate source using Chromium at the Responsive Contract frames: mobile `390×844`, compact `1024×768`, and wide `1520×1024`. Sign Up uses the real localized route; status images use a temporary local route rendering the production `DashboardEntryBoundary` with its dictionary copy. That route was removed before final checks. No registration was submitted and no live API feature test was performed. The Next dev badge and Clerk development-mode notice are local environment indicators.

All waiting and error states use the same centered composition. Retryable states show Retry and Sign out; generic access errors and inactive show Sign out only. Vietnamese light renders cover every state and frame; English light renders cover Sign Up, pending, and access error at all frames, plus connection-error and inactive at mobile. Dark-mode Vietnamese renders cover all states at mobile.

## Sign Up

<details><summary>Vietnamese — light and dark</summary>

| Theme | Mobile | Compact | Wide |
| --- | --- | --- | --- |
| Light | <img width="300" alt="Vietnamese Sign Up, light, 390×844" src="./signup-vi-mobile-390x844-light.png"> | <img width="300" alt="Vietnamese Sign Up, light, 1024×768" src="./signup-vi-compact-1024x768-light.png"> | <img width="300" alt="Vietnamese Sign Up, light, 1520×1024" src="./signup-vi-wide-1520x1024-light.png"> |
| Dark | <img width="300" alt="Vietnamese Sign Up, dark, 390×844" src="./signup-vi-mobile-390x844-dark.png"> | — | — |

</details>

<details><summary>English — light</summary>

| Mobile | Compact | Wide |
| --- | --- | --- |
| <img width="300" alt="English Sign Up, light, 390×844" src="./signup-en-mobile-390x844-light.png"> | <img width="300" alt="English Sign Up, light, 1024×768" src="./signup-en-compact-1024x768-light.png"> | <img width="300" alt="English Sign Up, light, 1520×1024" src="./signup-en-wide-1520x1024-light.png"> |

</details>

## Pending

<details><summary>Vietnamese — light and dark</summary>

| Theme | Mobile | Compact | Wide |
| --- | --- | --- | --- |
| Light | <img width="300" alt="Vietnamese pending, light, 390×844" src="./pending-vi-mobile-390x844-light.png"> | <img width="300" alt="Vietnamese pending, light, 1024×768" src="./pending-vi-compact-1024x768-light.png"> | <img width="300" alt="Vietnamese pending, light, 1520×1024" src="./pending-vi-wide-1520x1024-light.png"> |
| Dark | <img width="300" alt="Vietnamese pending, dark, 390×844" src="./pending-vi-mobile-390x844-dark.png"> | — | — |

</details>

<details><summary>English — light</summary>

| Mobile | Compact | Wide |
| --- | --- | --- |
| <img width="300" alt="English pending, light, 390×844" src="./pending-en-mobile-390x844-light.png"> | <img width="300" alt="English pending, light, 1024×768" src="./pending-en-compact-1024x768-light.png"> | <img width="300" alt="English pending, light, 1520×1024" src="./pending-en-wide-1520x1024-light.png"> |

</details>

## Connection error

<details><summary>Vietnamese — light and dark</summary>

| Theme | Mobile | Compact | Wide |
| --- | --- | --- | --- |
| Light | <img width="300" alt="Vietnamese connection error, light, 390×844" src="./connection-error-vi-mobile-390x844-light.png"> | <img width="300" alt="Vietnamese connection error, light, 1024×768" src="./connection-error-vi-compact-1024x768-light.png"> | <img width="300" alt="Vietnamese connection error, light, 1520×1024" src="./connection-error-vi-wide-1520x1024-light.png"> |
| Dark | <img width="300" alt="Vietnamese connection error, dark, 390×844" src="./connection-error-vi-mobile-390x844-dark.png"> | — | — |

</details>

<details><summary>English — light, mobile</summary>

<img width="300" alt="English connection error, light, 390×844" src="./connection-error-en-mobile-390x844-light.png">

</details>

## Generic access error

<details><summary>Vietnamese — light and dark</summary>

| Theme | Mobile | Compact | Wide |
| --- | --- | --- | --- |
| Light | <img width="300" alt="Vietnamese generic access error, light, 390×844" src="./access-error-vi-mobile-390x844-light.png"> | <img width="300" alt="Vietnamese generic access error, light, 1024×768" src="./access-error-vi-compact-1024x768-light.png"> | <img width="300" alt="Vietnamese generic access error, light, 1520×1024" src="./access-error-vi-wide-1520x1024-light.png"> |
| Dark | <img width="300" alt="Vietnamese generic access error, dark, 390×844" src="./access-error-vi-mobile-390x844-dark.png"> | — | — |

</details>

<details><summary>English — light</summary>

| Mobile | Compact | Wide |
| --- | --- | --- |
| <img width="300" alt="English generic access error, light, 390×844" src="./access-error-en-mobile-390x844-light.png"> | <img width="300" alt="English generic access error, light, 1024×768" src="./access-error-en-compact-1024x768-light.png"> | <img width="300" alt="English generic access error, light, 1520×1024" src="./access-error-en-wide-1520x1024-light.png"> |

</details>

## Inactive

<details><summary>Vietnamese — light and dark</summary>

| Theme | Mobile | Compact | Wide |
| --- | --- | --- | --- |
| Light | <img width="300" alt="Vietnamese inactive account, light, 390×844" src="./inactive-vi-mobile-390x844-light.png"> | <img width="300" alt="Vietnamese inactive account, light, 1024×768" src="./inactive-vi-compact-1024x768-light.png"> | <img width="300" alt="Vietnamese inactive account, light, 1520×1024" src="./inactive-vi-wide-1520x1024-light.png"> |
| Dark | <img width="300" alt="Vietnamese inactive account, dark, 390×844" src="./inactive-vi-mobile-390x844-dark.png"> | — | — |

</details>

<details><summary>English — light, mobile</summary>

<img width="300" alt="English inactive account, light, 390×844" src="./inactive-en-mobile-390x844-light.png">

</details>
