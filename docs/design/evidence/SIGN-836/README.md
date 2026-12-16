# SIGN-836 delivery pending design comparison

## Reference and candidate

The accepted reference is `smtp.png` (attachment 10440) on [SIGN-567](https://signapse-group.atlassian.net/browse/SIGN-567): configured/off, dark theme, sidebar open, 1520×1024 CSS px. The component keeps the approved two-column form and delivery-card composition. During a toggle, the saved On/Off label remains unchanged while a localized spinner and pending message appear in the delivery card. An unconfigured account gets an explicit instruction to save SMTP settings before enabling delivery.

The captures render the candidate `SmtpConfigurationForm` with current application styles and synthetic configured SMTP values. The surrounding dashboard shell is static fixture markup; the toggle action remains pending and does not call the API. Compact and mobile captures position the fixture's content scroll area on the delivery card so the affected state is visible.

## Captures

| Capture                                                     | State and viewport                                                                                             | Result                                                                                                                                                                           |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Wide](rendered/smtp-enabling-dark-wide-1520x1024.png)      | English, dark, enable pending with saved Off, 1520×1024, sidebar open, top of page                             | Preserves the approved two-column composition. Off remains visible beside the switch and the pending row fits below the saved-state description. No visible horizontal overflow. |
| [Compact](rendered/smtp-enabling-dark-compact-1024x768.png) | English, dark, enable pending with saved Off, 1024×768, sidebar collapsed, content positioned on delivery card | The delivery card and pending state fit the available width; the existing form content wraps without visible page overflow.                                                      |
| [Mobile](rendered/smtp-enabling-dark-mobile-390x844.png)    | English, dark, enable pending with saved Off, 390×844, sidebar closed, content positioned on delivery card     | The card stays within the viewport, helper and pending text wrap, and Off remains visible. No visible horizontal overflow.                                                       |

These captures verify component composition and wrapping only. Component tests cover keyboard activation, pending announcements, permissions, action success/failure, draft retention and conflict reload. QA/coordinator still own browser zoom, live dev behavior and delivered-build acceptance.
