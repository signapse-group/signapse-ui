// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }))

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }))
vi.mock("@clerk/nextjs", () => ({
  SignOutButton: ({
    children,
    redirectUrl,
  }: {
    children: import("react").ReactNode
    redirectUrl: string
  }) => <div data-sign-out-redirect={redirectUrl}>{children}</div>,
}))

import { DashboardEntryBoundary } from "@/components/dashboard-entry-boundary"

const copy = {
  pending: {
    title: "Setting up account",
    description: "Please try again shortly.",
  },
  connectionError: {
    title: "Connection problem",
    description: "Check your connection and try again.",
  },
  accessError: {
    title: "Access could not be verified",
    description: "Sign out to continue.",
  },
  inactive: {
    title: "Cannot access Signapse",
    description: "Sign out to continue.",
  },
  checking: "Checking account status.",
  retry: "Try again",
  signOut: "Sign out",
}

function renderBoundary(
  state: "pending" | "connection-error" | "access-error" | "inactive"
) {
  return render(
    <DashboardEntryBoundary state={state} signInHref="/vi/sign-in" copy={copy} />
  )
}

describe("dashboard entry boundary", () => {
  beforeEach(() => refresh.mockReset())
  afterEach(() => cleanup())

  it.each([
    ["pending", "Setting up account", "status", "Try again"],
    ["connection-error", "Connection problem", "alert", "Try again"],
    ["access-error", "Access could not be verified", "alert", null],
    ["inactive", "Cannot access Signapse", "alert", null],
  ] as const)(
    "shows the safe %s state",
    (state, title, announcementRole, retry) => {
      renderBoundary(state)

      expect(
        screen.getByRole("heading", { level: 1, name: title })
      ).toHaveFocus()
      expect(screen.getByRole(announcementRole)).toBeVisible()
      expect(screen.getByRole("button", { name: "Sign out" })).toBeVisible()
      const retryButton = screen.queryByRole("button", { name: "Try again" })
      if (retry) {
        expect(retryButton).toBeVisible()
      } else {
        expect(retryButton).not.toBeInTheDocument()
      }
    }
  )

  it("retries with a refresh from the keyboard and preserves the current route", async () => {
    const user = userEvent.setup()
    renderBoundary("pending")

    await user.tab()
    const retry = screen.getByRole("button", { name: "Try again" })
    expect(retry).toHaveFocus()
    await user.keyboard("{Enter}")

    expect(refresh).toHaveBeenCalledOnce()
    expect(
      screen.getByRole("heading", { name: "Setting up account" })
    ).toBeInTheDocument()
    expect(
      document.querySelector("[data-sign-out-redirect='/vi/sign-in']")
    ).toBeInTheDocument()
  })

  it("focuses the new blocking state and never exposes backend details", () => {
    const { rerender } = renderBoundary("pending")
    rerender(
      <DashboardEntryBoundary
        state="access-error"
        signInHref="/en/sign-in"
        copy={copy}
      />
    )

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Access could not be verified",
      })
    ).toHaveFocus()
    expect(document.body).not.toHaveTextContent(/private account|conflict|USER_/)
    expect(
      screen.queryByRole("button", { name: "Try again" })
    ).not.toBeInTheDocument()
  })

  it("moves focus into the dashboard when a retry succeeds", () => {
    const { rerender } = renderBoundary("connection-error")
    rerender(
      <DashboardEntryBoundary
        state="ready"
        signInHref="/vi/sign-in"
        copy={copy}
      >
        <main>
          <h1 tabIndex={-1}>Dashboard</h1>
        </main>
      </DashboardEntryBoundary>
    )

    expect(screen.getByRole("heading", { name: "Dashboard" })).toHaveFocus()
  })

  it.each(["Tổng quan", "Overview"])(
    "focuses the localized dashboard heading when the ready route first mounts (%s)",
    (heading) => {
      render(
        <DashboardEntryBoundary
          state="ready"
          signInHref="/vi/sign-in"
          copy={copy}
        >
          <main>
            <h1 tabIndex={-1}>{heading}</h1>
          </main>
        </DashboardEntryBoundary>
      )

      expect(
        screen.getByRole("heading", { level: 1, name: heading })
      ).toHaveFocus()
    }
  )
})
