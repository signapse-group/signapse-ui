// @vitest-environment jsdom

import { act, cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"

import {
  Sidebar,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function renderSidebar(width: number) {
  const listeners = new Set<() => void>()
  vi.stubGlobal("matchMedia", (query: string) => {
    const match = query.match(/\((min|max)-width:\s*(\d+)px\)/)
    return {
      get matches() {
        return match
          ? match[1] === "min"
            ? width >= Number(match[2])
            : width <= Number(match[2])
          : false
      },
      media: query,
      addEventListener: (_event: string, listener: () => void) =>
        listeners.add(listener),
      removeEventListener: (_event: string, listener: () => void) =>
        listeners.delete(listener),
    }
  })

  render(
    <SidebarProvider defaultOpen={false}>
      <Sidebar mobileTitle="Navigation">
        <span>Navigation links</span>
      </Sidebar>
      <SidebarTrigger />
    </SidebarProvider>
  )

  return (nextWidth: number) => {
    act(() => {
      width = nextWidth
      listeners.forEach((listener) => listener())
    })
  }
}

it.each([767, 767.5, 767.99])(
  "opens the navigation overlay at %s CSS pixels",
  async (width) => {
    renderSidebar(width)
    await userEvent.click(
      screen.getByRole("button", { name: "Toggle Sidebar" })
    )
    expect(
      await screen.findByRole("dialog", { name: "Navigation" })
    ).toBeVisible()
  }
)

it("uses the desktop sidebar at 768 CSS pixels", async () => {
  renderSidebar(768)
  await userEvent.click(screen.getByRole("button", { name: "Toggle Sidebar" }))
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  expect(
    screen.getByText("Navigation links").closest("[data-state]")
  ).toHaveAttribute("data-state", "expanded")
})

it("updates the navigation mode when the viewport crosses 768 pixels", async () => {
  const resize = renderSidebar(768)
  resize(767.5)
  await userEvent.click(screen.getByRole("button", { name: "Toggle Sidebar" }))
  expect(
    await screen.findByRole("dialog", { name: "Navigation" })
  ).toBeVisible()
})
