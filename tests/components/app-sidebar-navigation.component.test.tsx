// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react"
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
import type { NavSection } from "@/config/site"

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

function navigationTree() {
  return (
    <LocalizationProvider locale="en" dictionary={en}>
      <SidebarProvider defaultOpen>
        <NavMain sections={sections} />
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
})
