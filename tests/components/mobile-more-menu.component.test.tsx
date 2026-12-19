// @vitest-environment jsdom

import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({
  replace: vi.fn(),
  setTheme: vi.fn(),
  theme: "system",
}))

vi.mock("next/navigation", () => ({
  usePathname: () => "/en/roles/create",
  useRouter: () => ({ replace: state.replace }),
  useSearchParams: () => new URLSearchParams("page=2&filter=active"),
}))
vi.mock("@/components/preference-theme", () => ({
  useTheme: () => ({ theme: state.theme, setTheme: state.setTheme }),
}))

import { en } from "@/app/lib/i18n/dictionaries/en"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { MobileMoreMenu } from "@/components/mobile-more-menu"

function renderMenu() {
  return render(
    <LocalizationProvider locale="en" dictionary={en}>
      <MobileMoreMenu />
    </LocalizationProvider>
  )
}

describe("mobile More menu", () => {
  beforeEach(() => {
    state.replace.mockReset()
    state.setTheme.mockReset()
    state.theme = "system"
  })
  afterEach(cleanup)

  it("opens with keyboard and announces the selected locale and system theme", async () => {
    const user = userEvent.setup()
    renderMenu()
    await user.tab()
    expect(screen.getByRole("button", { name: "More" })).toHaveFocus()
    await user.keyboard("{Enter}")
    const menu = await screen.findByRole("menu", { name: "More" })
    expect(
      within(menu).getByRole("menuitemradio", { name: "English" })
    ).toHaveAttribute("aria-checked", "true")
    expect(
      within(menu).getByRole("menuitemradio", { name: "System" })
    ).toHaveAttribute("aria-checked", "true")
    expect(
      within(menu).getByRole("menuitemradio", { name: "Dark" })
    ).toHaveAttribute("aria-checked", "false")
  })

  it("changes language while retaining the route and query", async () => {
    const user = userEvent.setup()
    renderMenu()
    await user.click(screen.getByRole("button", { name: "More" }))
    await user.click(
      await screen.findByRole("menuitemradio", { name: "Vietnamese" })
    )
    expect(state.replace).toHaveBeenCalledWith(
      "/vi/roles/create?page=2&filter=active"
    )
  })

  it("changes appearance directly", async () => {
    const user = userEvent.setup()
    renderMenu()
    await user.click(screen.getByRole("button", { name: "More" }))
    await user.click(await screen.findByRole("menuitemradio", { name: "Dark" }))
    expect(state.setTheme).toHaveBeenCalledWith("dark", expect.anything())
  })
})
