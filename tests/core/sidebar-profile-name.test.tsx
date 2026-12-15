import { expect, it, vi } from "vitest"
import { Children, isValidElement } from "react"

const { profile } = vi.hoisted(() => ({
  profile: {
    firstName: "Name",
    lastName: "Backend",
    permissions: ["workspace:read"],
  },
}))

vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => ({ isAuthenticated: true }),
  currentUser: async () => ({
    fullName: "Clerk Name",
    imageUrl: "",
    username: null,
  }),
}))
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}))
vi.mock("@/app/lib/i18n/server", () => ({
  getRequestLocale: async () => "en",
  getServerDictionary: async () => ({
    auth: {
      account: "Account",
      provisioningPendingTitle: "Pending",
      provisioningPendingDescription: "Try again.",
      provisioningChecking: "Checking.",
      connectionErrorTitle: "Connection error",
      connectionErrorDescription: "Try again.",
      accessErrorTitle: "Access error",
      accessErrorDescription: "Sign out.",
      inactiveTitle: "Inactive",
      inactiveDescription: "Sign out.",
      signOut: "Sign out",
    },
    common: { retry: "Retry" },
    navigation: {},
  }),
}))
vi.mock("@/app/lib/permissions-server", () => ({
  getCurrentDashboardEntry: async () => ({ kind: "ready", profile }),
  getCurrentPermissions: async () => [],
  getCurrentMe: async () => profile,
}))
vi.mock("@/app/api/workspaces/action", () => ({
  getMyWorkspaces: async () => ({
    content: [
      {
        id: 1,
        name: "Research",
        currentWorkspace: true,
        createdDate: "2026-01-01T00:00:00Z",
        lastModifiedDate: "2026-01-01T00:00:00Z",
      },
    ],
    number: 0,
    size: 2000,
    totalElements: 1,
    totalPages: 1,
    last: true,
    first: true,
    empty: false,
  }),
}))
vi.mock("@/components/app-sidebar", () => ({ AppSidebar: () => null }))
vi.mock("@/components/app-header", () => ({ AppHeader: () => null }))
vi.mock("@/components/personal-notes-quick-sheet", () => ({
  PersonalNotesQuickSheet: () => null,
}))
vi.mock("@/components/protected-ai-assistant", () => ({
  ProtectedAiAssistant: () => null,
}))
vi.mock("@/components/workspace-switcher", () => ({
  WorkspaceSwitcher: () => null,
}))

import Layout from "@/app/[lang]/(main)/layout"
import { AppSidebar } from "@/components/app-sidebar"

function sidebarName(node: unknown): string | undefined {
  if (
    !isValidElement<{
      children?: React.ReactNode
      user?: { fullName: string }
    }>(node)
  ) {
    return undefined
  }
  if (node.type === AppSidebar) return node.props.user?.fullName
  return Children.toArray(node.props.children).map(sidebarName).find(Boolean)
}

it("reads the sidebar name from Signapse and refreshes it with the profile", async () => {
  expect(sidebarName(await Layout({ children: null }))).toBe("Backend Name")
  profile.firstName = "Updated"
  expect(sidebarName(await Layout({ children: null }))).toBe("Backend Updated")
  profile.firstName = ""
  profile.lastName = ""
  expect(sidebarName(await Layout({ children: null }))).toBe("Account")
})
