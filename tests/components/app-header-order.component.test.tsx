// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import Link from "next/link"
import { afterEach, expect, it, vi } from "vitest"

vi.mock("@/components/app-breadcrumbs", () => ({
  AppBreadcrumb: () => (
    <nav aria-label="Breadcrumb">
      <Link href="/roles">Roles</Link>
    </nav>
  ),
}))
vi.mock("@/components/ui/sidebar", () => ({
  SidebarTrigger: () => <button>Navigation</button>,
}))
vi.mock("@/components/language-selector", () => ({
  LanguageSelector: () => <button>Language</button>,
}))
vi.mock("@/components/mode-toggle", () => ({
  ModeToggle: () => <button>Appearance</button>,
}))
vi.mock("@/components/mobile-more-menu", () => ({
  MobileMoreMenu: () => <button>More</button>,
}))

import { AppHeader } from "@/components/app-header"

afterEach(cleanup)

it.each(["desktop", "mobile"] as const)(
  "follows the %s header order with the keyboard",
  async (layout) => {
    render(
      <AppHeader
        toggleLabel="Navigation"
        workspace={<button>Workspace</button>}
        notes={<button>Notes</button>}
      />
    )

    const [desktopBreadcrumb, mobileBreadcrumb] = screen.getAllByRole(
      "navigation",
      { name: "Breadcrumb" }
    )
    const desktopContainer = desktopBreadcrumb.parentElement!
    const mobileContainer = mobileBreadcrumb.parentElement!
    const language = screen.getByRole("button", { name: "Language" })
    const appearance = screen.getByRole("button", { name: "Appearance" })
    const more = screen.getByRole("button", { name: "More" })
    // jsdom does not apply responsive CSS; emulate which controls are visible.
    if (layout === "desktop") {
      mobileContainer.style.display = "none"
      more.parentElement!.style.display = "none"
    } else {
      desktopContainer.style.display = "none"
      language.parentElement!.style.display = "none"
      appearance.parentElement!.style.display = "none"
    }

    const expected =
      layout === "desktop"
        ? [
            "Navigation",
            "Roles",
            "Workspace",
            "Notes",
            "Language",
            "Appearance",
          ]
        : ["Navigation", "Workspace", "Notes", "More", "Roles"]
    const user = userEvent.setup()
    for (const name of expected) {
      await user.tab()
      expect(document.activeElement).toHaveAccessibleName(name)
    }
    expect(screen.getAllByRole("button", { name: "Workspace" })).toHaveLength(1)
    expect(screen.getAllByRole("button", { name: "Notes" })).toHaveLength(1)
  }
)
