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

it("keeps the library under Telegram without a generic detail crumb", () => {
  mocks.pathname = "/vi/telegram/templates"
  render(
    <LocalizationProvider locale="vi" dictionary={viDictionary}>
      <AppBreadcrumb />
    </LocalizationProvider>
  )
  expect(screen.getByText("Telegram")).toHaveAttribute("aria-current", "page")
  expect(screen.queryByText(viDictionary.common.detail)).toBeNull()
})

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
        screen.getByRole("link", { name: dictionary.navigation.overview })
      ).toHaveAttribute("href", `/${locale}`)
      expect(
        screen.queryByText(dictionary.common.create, { exact: true })
      ).not.toBeInTheDocument()
    }
  )

  it.each([
    { locale: "en" as const, dictionary: en, pathname: "/en" },
    {
      locale: "vi" as const,
      dictionary: viDictionary,
      pathname: "/vi",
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

describe("permission-dependent detail breadcrumbs", () => {
  const routes = [
    {
      path: "blogs",
      permission: "blog",
      feature: { en: "Blog", vi: "Blog" },
      desktopMode: "detail",
    },
    {
      path: "news-outlets",
      permission: "news-outlet",
      feature: { en: "News outlets", vi: "Nguồn tin" },
      desktopMode: "detail",
    },
    {
      path: "ai-provider-configs",
      permission: "ai-provider-config",
      feature: { en: "AI connections", vi: "Kết nối AI" },
      desktopMode: "edit",
    },
  ] as const

  for (const route of routes) {
    for (const { locale, dictionary } of [
      { locale: "en" as const, dictionary: en },
      { locale: "vi" as const, dictionary: viDictionary },
    ]) {
      it.each([
        { suffixes: ["read", "update"], mode: "edit" as const },
        { suffixes: ["read"], mode: "detail" as const },
      ])(
        `shows ${route.path} $mode in ${locale} according to the page mode`,
        ({ suffixes, mode }) => {
          mocks.pathname = `/${locale}/${route.path}/123`
          render(
            <LocalizationProvider locale={locale} dictionary={dictionary}>
              <PermissionProvider
                permissions={suffixes.map(
                  (suffix) => `${route.permission}:${suffix}`
                )}
              >
                <AppBreadcrumb />
              </PermissionProvider>
            </LocalizationProvider>
          )

          expect(screen.getByText(route.feature[locale])).toHaveAttribute(
            "href",
            `/${locale}/${route.path}`
          )
          const mobileMode = screen.getByText(dictionary.common[mode], {
            selector: ".md\\:hidden",
          })
          expect(
            mobileMode.closest('[aria-current="page"]')
          ).toBeInTheDocument()
          expect(
            screen.getByText(dictionary.common[route.desktopMode], {
              selector: ".hidden.md\\:inline",
            })
          ).toBeInTheDocument()
        }
      )

      it.each([{ suffixes: [] }, { suffixes: ["update"] }])(
        `shows no ${route.path} mode on mobile without read permission in ${locale} ($suffixes)`,
        ({ suffixes }) => {
          mocks.pathname = `/${locale}/${route.path}/123`
          render(
            <LocalizationProvider locale={locale} dictionary={dictionary}>
              <PermissionProvider
                permissions={suffixes.map(
                  (suffix) => `${route.permission}:${suffix}`
                )}
              >
                <AppBreadcrumb />
              </PermissionProvider>
            </LocalizationProvider>
          )

          const feature = screen.getByText(route.feature[locale], {
            selector: '[aria-current="page"]',
          })
          expect(feature).toHaveClass("md:hidden")
          const desktopMode = screen.getByText(
            dictionary.common[route.desktopMode]
          )
          expect(desktopMode.closest("li")).toHaveClass("hidden", "md:block")
          expect(desktopMode.closest("li")?.previousElementSibling).toHaveClass(
            "hidden",
            "md:block"
          )
          expect(
            screen.getByText(route.feature[locale], { selector: "a" })
          ).toHaveClass("focus:block", "md:block")
        }
      )
    }
  }

  it.each(routes)("keeps Create for the $path route", ({ path }) => {
    mocks.pathname = `/en/${path}/create`
    render(
      <LocalizationProvider locale="en" dictionary={en}>
        <AppBreadcrumb />
      </LocalizationProvider>
    )

    expect(screen.getByText("Create")).toHaveAttribute("aria-current", "page")
  })

  it("supports a valid numeric route ID and wildcard permissions", () => {
    mocks.pathname = "/en/blogs/1e2"
    render(
      <LocalizationProvider locale="en" dictionary={en}>
        <PermissionProvider permissions={["*"]}>
          <AppBreadcrumb />
        </PermissionProvider>
      </LocalizationProvider>
    )

    expect(
      screen.getByText("Edit", { selector: ".md\\:hidden" })
    ).toBeInTheDocument()
  })

  it("does not show Edit for an invalid AI connection ID without read access", () => {
    mocks.pathname = "/en/ai-provider-configs/0"
    render(
      <LocalizationProvider locale="en" dictionary={en}>
        <PermissionProvider permissions={["ai-provider-config:update"]}>
          <AppBreadcrumb />
        </PermissionProvider>
      </LocalizationProvider>
    )

    expect(
      screen.getByText("AI connections", { selector: '[aria-current="page"]' })
    ).toHaveClass("md:hidden")
    expect(screen.getByText("Edit").closest("li")).toHaveClass(
      "hidden",
      "md:block"
    )
  })
})
