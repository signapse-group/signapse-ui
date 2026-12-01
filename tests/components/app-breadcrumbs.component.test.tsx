// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ pathname: "/en/roles/create" }))

vi.mock("next/navigation", () => ({
  usePathname: () => mocks.pathname,
}))

import { AppBreadcrumb } from "@/components/app-breadcrumbs"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { PermissionProvider } from "@/components/permission-provider"

afterEach(cleanup)

describe("role route breadcrumbs", () => {
  it.each([
    {
      locale: "en" as const,
      pathname: "/en/roles/create",
      dictionary: en,
      roleLabel: "Roles",
      createLabel: "Create role",
    },
    {
      locale: "vi" as const,
      pathname: "/vi/roles/create",
      dictionary: viDictionary,
      roleLabel: "Vai trò",
      createLabel: "Tạo vai trò",
    },
  ])(
    "uses the localized Roles and Create role labels for $locale",
    ({ locale, pathname, dictionary, roleLabel, createLabel }) => {
      mocks.pathname = pathname

      render(
        <LocalizationProvider locale={locale} dictionary={dictionary}>
          <AppBreadcrumb />
        </LocalizationProvider>
      )

      const breadcrumb = screen.getByRole("navigation", {
        name: dictionary.navigation.breadcrumb,
      })
      expect(breadcrumb).toHaveTextContent(roleLabel)
      expect(breadcrumb).toHaveTextContent(createLabel)
      expect(screen.getByText(roleLabel).closest("li")).not.toHaveClass(
        "hidden"
      )
      expect(
        screen.getByText(dictionary.navigation.overview).closest("li")
      ).toHaveClass("hidden")
      expect(
        screen.queryByText(dictionary.common.create, { exact: true })
      ).not.toBeInTheDocument()
    }
  )

  it.each([
    { locale: "en" as const, dictionary: en, pathname: "/en/dashboard" },
    {
      locale: "vi" as const,
      dictionary: viDictionary,
      pathname: "/vi/dashboard",
    },
  ])(
    "keeps the Overview identity available on mobile in $locale",
    ({ locale, dictionary, pathname }) => {
      mocks.pathname = pathname
      render(
        <LocalizationProvider locale={locale} dictionary={dictionary}>
          <AppBreadcrumb />
        </LocalizationProvider>
      )
      expect(
        screen.getByText(dictionary.navigation.overview).closest("li")
      ).not.toHaveClass("hidden")
    }
  )
})

describe("system prompt breadcrumbs", () => {
  it.each([
    { locale: "en" as const, dictionary: en, canEdit: true, action: "Edit" },
    {
      locale: "en" as const,
      dictionary: en,
      canEdit: false,
      action: "Details",
    },
    {
      locale: "vi" as const,
      dictionary: viDictionary,
      canEdit: true,
      action: "Chỉnh sửa",
    },
    {
      locale: "vi" as const,
      dictionary: viDictionary,
      canEdit: false,
      action: "Chi tiết",
    },
  ])(
    "shows the feature and $action on mobile for $locale",
    ({ locale, dictionary, canEdit, action }) => {
      mocks.pathname = `/${locale}/system-prompts/SIGNAL_ENGINE_ASSESSMENT`
      render(
        <LocalizationProvider locale={locale} dictionary={dictionary}>
          <PermissionProvider
            permissions={
              canEdit
                ? ["system-prompt:read", "system-prompt:update"]
                : ["system-prompt:read"]
            }
          >
            <AppBreadcrumb />
          </PermissionProvider>
        </LocalizationProvider>
      )

      expect(screen.getByText(action)).toHaveAttribute("aria-current", "page")
      const featureLink = screen.getByText(
        dictionary.navigation.systemPrompts,
        {
          selector: "a",
        }
      )
      expect(featureLink).toHaveAttribute("href", `/${locale}/system-prompts`)
      expect(featureLink).toHaveClass("md:hidden")
      expect(screen.getByText(action).closest("li")).toHaveClass("md:hidden")
      expect(
        screen.getByText(dictionary.navigation.systemPrompts, {
          selector: "span[aria-current=page]",
        })
      ).toHaveClass("hidden", "md:block")
    }
  )

  it.each([{ permissions: [] }, { permissions: ["system-prompt:update"] }])(
    "does not claim an edit or detail mode without read permission ($permissions)",
    ({ permissions }) => {
      mocks.pathname = "/en/system-prompts/SIGNAL_ENGINE_ASSESSMENT"
      render(
        <LocalizationProvider locale="en" dictionary={en}>
          <PermissionProvider permissions={permissions}>
            <AppBreadcrumb />
          </PermissionProvider>
        </LocalizationProvider>
      )

      expect(screen.queryByText(en.common.edit)).not.toBeInTheDocument()
      expect(screen.queryByText(en.common.detail)).not.toBeInTheDocument()
      expect(screen.getByText(en.navigation.systemPrompts)).toHaveAttribute(
        "aria-current",
        "page"
      )
    }
  )
})
