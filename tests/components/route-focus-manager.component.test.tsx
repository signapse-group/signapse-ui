// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import Link from "next/link"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const navigation = vi.hoisted(() => ({ pathname: "/vi" }))

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
}))
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: vi.fn() }))

import { useIsMobile } from "@/hooks/use-mobile"
import { RouteFocusManager } from "@/app/[lang]/(main)/route-focus-manager"
import {
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar"

const mockUseIsMobile = vi.mocked(useIsMobile)

function SidebarState() {
  const { openMobile } = useSidebar()
  return (
    <output data-testid="mobile-sidebar-state">{String(openMobile)}</output>
  )
}

function routeFocusManagerTree() {
  return (
    <SidebarProvider>
      <SidebarTrigger />
      <RouteFocusManager />
      <SidebarState />
      <aside data-slot="sidebar">
        <Link
          href="/vi/roles"
          data-sidebar-navigation
          onClick={(event) => event.preventDefault()}
        >
          Sidebar Roles
        </Link>
      </aside>
      <Link href="/vi/roles" onClick={(event) => event.preventDefault()}>
        In-page Roles
      </Link>
      <main id="main-content" tabIndex={-1}>
        Destination content
      </main>
    </SidebarProvider>
  )
}

describe("RouteFocusManager", () => {
  beforeEach(() => {
    navigation.pathname = "/vi"
    window.history.replaceState(null, "", "/vi")
    mockUseIsMobile.mockReturnValue(false)
  })

  afterEach(() => cleanup())

  it("moves focus to main content after a sidebar link changes route", async () => {
    const user = userEvent.setup()
    const { rerender } = render(routeFocusManagerTree())
    const main = screen.getByRole("main")

    await user.click(screen.getByRole("link", { name: "Sidebar Roles" }))
    navigation.pathname = "/vi/roles"
    rerender(routeFocusManagerTree())

    expect(main).toHaveFocus()
  })

  it("restores main focus after a history traversal drops focus", () => {
    const { rerender } = render(routeFocusManagerTree())

    window.history.replaceState(null, "", "/vi/roles")
    window.dispatchEvent(new PopStateEvent("popstate"))
    navigation.pathname = "/vi/roles"
    rerender(routeFocusManagerTree())

    expect(screen.getByRole("main")).toHaveFocus()
  })

  it("preserves existing focus after history navigation", () => {
    const { rerender } = render(routeFocusManagerTree())
    const link = screen.getByRole("link", { name: "In-page Roles" })
    link.focus()

    window.history.replaceState(null, "", "/vi/roles")
    window.dispatchEvent(new PopStateEvent("popstate"))
    navigation.pathname = "/vi/roles"
    rerender(routeFocusManagerTree())

    expect(link).toHaveFocus()
  })

  it("leaves focus alone for links inside page content", async () => {
    const user = userEvent.setup()
    const { rerender } = render(routeFocusManagerTree())
    const main = screen.getByRole("main")

    await user.click(screen.getByRole("link", { name: "In-page Roles" }))
    navigation.pathname = "/vi/roles"
    rerender(routeFocusManagerTree())

    expect(main).not.toHaveFocus()
  })

  it("closes an open mobile sidebar before focusing its destination", async () => {
    mockUseIsMobile.mockReturnValue(true)
    const user = userEvent.setup()
    const { rerender } = render(routeFocusManagerTree())

    await user.click(screen.getByRole("button", { name: "Toggle Sidebar" }))
    expect(screen.getByTestId("mobile-sidebar-state")).toHaveTextContent("true")

    await user.click(screen.getByRole("link", { name: "Sidebar Roles" }))
    navigation.pathname = "/vi/roles"
    rerender(routeFocusManagerTree())

    expect(screen.getByTestId("mobile-sidebar-state")).toHaveTextContent(
      "false"
    )
    expect(screen.getByRole("main")).toHaveFocus()
  })
})
