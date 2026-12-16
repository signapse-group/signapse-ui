// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const navigation = vi.hoisted(() => ({ pathname: "/vi" }))

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
}))
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }))

import { en } from "@/app/lib/i18n/dictionaries/en"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { NavMain } from "@/components/app-sidebar"
import { SidebarProvider } from "@/components/ui/sidebar"
import {
  createSiteConfig,
  filterNavItemsByPermissions,
  type NavSection,
} from "@/config/site"

const sections = [
  {
    id: "administration",
    title: "Administration",
    items: [
      {
        id: "user-management",
        title: "User management",
        url: "/users",
        items: [
          { id: "users", title: "Users", url: "/users" },
          {
            id: "contact-requests",
            title: "Contact requests",
            url: "/contact-requests",
          },
        ],
      },
    ],
  },
] satisfies NavSection[]

function navigationTree(
  defaultOpen = true,
  navSections: NavSection[] = sections
) {
  return (
    <LocalizationProvider locale="en" dictionary={en}>
      <SidebarProvider defaultOpen={defaultOpen}>
        <NavMain sections={navSections} />
      </SidebarProvider>
    </LocalizationProvider>
  )
}

describe("sidebar grouped navigation", () => {
  beforeEach(() => {
    navigation.pathname = "/vi"
  })

  afterEach(cleanup)

  it("opens the group and marks its child active after route navigation", () => {
    const { rerender } = render(navigationTree())

    expect(
      screen.queryByRole("link", { name: "Contact requests" })
    ).not.toBeInTheDocument()

    navigation.pathname = "/vi/contact-requests"
    rerender(navigationTree())

    const activeLink = screen.getByRole("link", { name: "Contact requests" })
    expect(activeLink).toHaveAttribute("aria-current", "page")
    expect(activeLink).toBeVisible()
    expect(screen.getAllByRole("link", { current: "page" })).toHaveLength(1)
  })

  it("identifies the current child while the collapsed group menu is closed", async () => {
    const user = userEvent.setup()
    const { rerender } = render(navigationTree(false))
    const group = screen.getByRole("button", { name: "User management" })
    expect(group).not.toHaveAttribute("data-active")

    navigation.pathname = "/vi/contact-requests"
    rerender(navigationTree(false))

    expect(group).toHaveAttribute("data-active")
    expect(group).toHaveAccessibleDescription("Current page: Contact requests")
    expect(group).not.toHaveAttribute("aria-current")
    expect(screen.queryByRole("menu")).not.toBeInTheDocument()

    await user.click(group)
    expect(
      screen.getByRole("menuitem", { name: "Contact requests" })
    ).toHaveAttribute("aria-current", "page")
  })

  it("shows Users in the sidebar to an actor with only user:view", async () => {
    const user = userEvent.setup()
    const readOnlySections = filterNavItemsByPermissions(
      createSiteConfig(en).navMain,
      ["user:view"]
    )
    render(navigationTree(true, readOnlySections))

    await user.click(
      screen.getByRole("button", { name: en.navigation.usersAndPermissions })
    )

    expect(
      screen.getByRole("link", { name: en.navigation.users })
    ).toHaveAttribute("href", "/en/users")
    expect(
      screen.queryByRole("link", { name: en.navigation.roles })
    ).not.toBeInTheDocument()
  })
})
