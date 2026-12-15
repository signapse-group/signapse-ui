// @vitest-environment jsdom

import type { ReactNode } from "react"
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { LocalizationProvider } from "@/app/lib/i18n/provider"

const state = vi.hoisted(() => ({
  permissions: [] as string[],
  getWorkspaces: vi.fn(),
}))

vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn(), currentUser: vi.fn() }))
vi.mock("@clerk/nextjs", () => ({
  SignOutButton: ({ children }: { children: ReactNode }) => children,
}))
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}))
vi.mock("next/navigation", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/navigation")>()
  return { ...actual, useRouter: () => ({ refresh: vi.fn() }) }
})
vi.mock("@/app/lib/dev-auth-mode", () => ({
  getDevAuthUser: () => null,
  isDevAuthModeEnabled: () => true,
  isP0FixtureModeEnabled: () => false,
}))
vi.mock("@/app/lib/permissions-server", () => ({
  getCurrentDashboardEntry: async () => ({ kind: "dev-bypass" }),
  getCurrentPermissions: async () => state.permissions,
  getCurrentMe: async () => null,
}))
vi.mock("@/app/lib/i18n/server", async () => {
  const { en } = await import("@/app/lib/i18n/dictionaries/en")
  return {
    getRequestLocale: async () => "en",
    getServerDictionary: async () => en,
  }
})
vi.mock("@/app/api/workspaces/action", () => ({
  getMyWorkspaces: state.getWorkspaces,
}))
vi.mock("@/components/app-sidebar", () => ({ AppSidebar: () => null }))
vi.mock("@/app/[lang]/(main)/route-focus-manager", () => ({
  RouteFocusManager: () => null,
}))
vi.mock("@/components/app-breadcrumbs", () => ({ AppBreadcrumb: () => null }))
vi.mock("@/components/language-selector", () => ({
  LanguageSelector: () => null,
}))
vi.mock("@/components/mode-toggle", () => ({ ModeToggle: () => null }))
vi.mock("@/components/mobile-more-menu", () => ({ MobileMoreMenu: () => null }))
vi.mock("@/components/workspace-switcher", () => ({
  WorkspaceSwitcher: () => <button>Workspace</button>,
}))
vi.mock("@/components/personal-notes-quick-sheet", () => ({
  PersonalNotesQuickSheet: () => <button>Notes</button>,
}))
vi.mock("@/components/protected-ai-assistant", () => ({
  ProtectedAiAssistant: () => null,
}))
vi.mock("@/components/permission-provider", () => ({
  PermissionProvider: ({ children }: { children: ReactNode }) => children,
}))
vi.mock("@/components/ui/sidebar", () => ({
  SidebarInset: ({ children }: { children: ReactNode }) => (
    <main>{children}</main>
  ),
  SidebarProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  SidebarTrigger: () => <button>Navigation</button>,
}))
vi.mock(
  "@/app/[lang]/(main)/system-prompts/system-prompt-draft-provider",
  () => ({
    SystemPromptDraftProvider: ({ children }: { children: ReactNode }) =>
      children,
  })
)
vi.mock(
  "@/app/[lang]/(main)/ai-provider-configs/ai-provider-config-draft-provider",
  () => ({
    AiProviderConfigDraftProvider: ({ children }: { children: ReactNode }) =>
      children,
  })
)

import Layout from "@/app/[lang]/(main)/layout"

describe("app shell permissions", () => {
  beforeEach(() => {
    state.getWorkspaces.mockReset().mockImplementation(async () => {
      if (!state.permissions.includes("workspace:read")) {
        return {
          content: [],
          number: 0,
          size: 2000,
          totalElements: 0,
          totalPages: 0,
          last: true,
          first: true,
          empty: true,
        }
      }

      return {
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
      }
    })
  })
  afterEach(cleanup)

  it.each([
    { permissions: [], workspace: false, notes: false },
    { permissions: ["workspace:read"], workspace: true, notes: false },
    {
      permissions: ["workspace:read", "personal-note:read"],
      workspace: true,
      notes: true,
    },
  ])(
    "renders independent controls for $permissions",
    async ({ permissions, workspace, notes }) => {
      state.permissions = permissions
      const layout = await Layout({ children: <div>Page</div> })
      render(
        <LocalizationProvider locale="en" dictionary={en}>
          {layout}
        </LocalizationProvider>
      )
      expect(!!screen.queryByRole("button", { name: "Workspace" })).toBe(
        workspace
      )
      expect(!!screen.queryByRole("button", { name: "Notes" })).toBe(notes)
      expect(state.getWorkspaces).toHaveBeenCalledTimes(workspace ? 1 : 0)
      if (workspace) {
        expect(screen.getByText("Page")).toBeInTheDocument()
      } else {
        expect(screen.getByRole("button", { name: "Sign out" })).toBeVisible()
        expect(screen.queryByText("Page")).not.toBeInTheDocument()
      }
    }
  )
})
