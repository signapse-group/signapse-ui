import { describe, expect, it } from "vitest"

import { en } from "@/app/lib/i18n/dictionaries/en"
import {
  getSmtpConfigurationAccess,
  SMTP_CONFIGURATION_CREATE_PERMISSION,
  SMTP_CONFIGURATION_DELETE_PERMISSION,
  SMTP_CONFIGURATION_READ_PERMISSION,
  SMTP_CONFIGURATION_TEST_PERMISSION,
  SMTP_CONFIGURATION_TOGGLE_PERMISSION,
  SMTP_CONFIGURATION_UPDATE_PERMISSION,
} from "@/app/lib/smtp-configuration/permissions"
import { createSiteConfig, filterNavItemsByPermissions } from "@/config/site"

describe("Email delivery navigation", () => {
  const sections = createSiteConfig(en).navMain

  it("shows the localized route under System configuration for readers", () => {
    const filtered = filterNavItemsByPermissions(sections, [
      SMTP_CONFIGURATION_READ_PERMISSION,
    ])
    const systemConfiguration = filtered
      .flatMap((section) => section.items)
      .find((item) => item.id === "system-configuration")

    expect(systemConfiguration?.items).toContainEqual(
      expect.objectContaining({
        id: "email-delivery",
        title: en.navigation.emailDelivery,
        url: "/email-delivery",
      })
    )
  })

  it("hides the item from manage-only users and users without read permission", () => {
    for (const permissions of [[], [SMTP_CONFIGURATION_CREATE_PERMISSION]]) {
      const filtered = filterNavItemsByPermissions(sections, permissions)
      const ids = filtered.flatMap((section) =>
        section.items.flatMap((item) => [
          item.id,
          ...(item.items?.map((subItem) => subItem.id) ?? []),
        ])
      )

      expect(ids).not.toContain("email-delivery")
      expect(ids).not.toContain("system-configuration")
    }
  })

  it.each([
    [SMTP_CONFIGURATION_CREATE_PERMISSION, "create"],
    [SMTP_CONFIGURATION_UPDATE_PERMISSION, "update"],
    [SMTP_CONFIGURATION_DELETE_PERMISSION, "delete"],
    [SMTP_CONFIGURATION_TEST_PERMISSION, "test"],
    [SMTP_CONFIGURATION_TOGGLE_PERMISSION, "toggle"],
  ] as const)(
    "resolves %s without granting other actions",
    (permission, action) => {
      expect(getSmtpConfigurationAccess([permission])).toEqual({
        create: action === "create",
        update: action === "update",
        delete: action === "delete",
        test: action === "test",
        toggle: action === "toggle",
      })
    }
  )
})
