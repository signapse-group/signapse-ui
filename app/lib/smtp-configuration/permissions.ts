import { hasPermission } from "@/app/lib/permissions"

export const SMTP_CONFIGURATION_READ_PERMISSION = "smtp-configuration:read"
export const SMTP_CONFIGURATION_CREATE_PERMISSION = "smtp-configuration:create"
export const SMTP_CONFIGURATION_UPDATE_PERMISSION = "smtp-configuration:update"
export const SMTP_CONFIGURATION_DELETE_PERMISSION = "smtp-configuration:delete"
export const SMTP_CONFIGURATION_TEST_PERMISSION = "smtp-configuration:test"
export const SMTP_CONFIGURATION_TOGGLE_PERMISSION = "smtp-configuration:toggle"

export const SMTP_CONFIGURATION_NAV_PERMISSIONS = [
  SMTP_CONFIGURATION_READ_PERMISSION,
] as const

export function getSmtpConfigurationAccess(permissions: readonly string[]) {
  return {
    create: hasPermission(permissions, SMTP_CONFIGURATION_CREATE_PERMISSION),
    update: hasPermission(permissions, SMTP_CONFIGURATION_UPDATE_PERMISSION),
    delete: hasPermission(permissions, SMTP_CONFIGURATION_DELETE_PERMISSION),
    test: hasPermission(permissions, SMTP_CONFIGURATION_TEST_PERMISSION),
    toggle: hasPermission(permissions, SMTP_CONFIGURATION_TOGGLE_PERMISSION),
  }
}

export type SmtpConfigurationAccess = ReturnType<
  typeof getSmtpConfigurationAccess
>
