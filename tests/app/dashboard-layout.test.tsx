import {
  Children,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const {
  auth,
  currentUser,
  cookies,
  getCurrentDashboardEntry,
  getCurrentMe,
  getCurrentPermissions,
  getWorkspaceContext,
  loadWorkspaceDataForCurrentContext,
  getRequestLocale,
  getServerDictionary,
  isDevAuthModeEnabled,
  isP0FixtureModeEnabled,
} = vi.hoisted(() => ({
  auth: vi.fn(),
  currentUser: vi.fn(),
  cookies: vi.fn(),
  getCurrentDashboardEntry: vi.fn(),
  getCurrentMe: vi.fn(),
  getCurrentPermissions: vi.fn(),
  getWorkspaceContext: vi.fn(),
  loadWorkspaceDataForCurrentContext: vi.fn(),
  getRequestLocale: vi.fn(),
  getServerDictionary: vi.fn(),
  isDevAuthModeEnabled: vi.fn(),
  isP0FixtureModeEnabled: vi.fn(),
}))

vi.mock("@clerk/nextjs/server", () => ({ auth, currentUser }))
vi.mock("next/headers", () => ({ cookies }))
vi.mock("@/app/lib/workspaces/current", () => ({
  getWorkspaceContext,
  loadWorkspaceDataForCurrentContext,
}))
vi.mock("@/app/lib/dev-auth-mode", () => ({
  getDevAuthUser: () => ({
    id: "dev",
    imageUrl: "",
    fullName: "Dev",
    username: "dev",
  }),
  isDevAuthModeEnabled,
  isP0FixtureModeEnabled,
}))
vi.mock("@/app/lib/i18n/server", () => ({
  getRequestLocale,
  getServerDictionary,
}))
vi.mock("@/app/lib/permissions-server", () => ({
  getCurrentDashboardEntry,
  getCurrentMe,
  getCurrentPermissions,
}))
vi.mock("@/components/protected-ai-assistant", () => ({
  ProtectedAiAssistant: () => null,
}))
vi.mock("@/components/workspace-onboarding-screen", () => ({
  WorkspaceOnboardingScreen: () => <div>first workspace setup</div>,
}))

import Layout from "@/app/[lang]/(main)/layout"
import DashboardPage from "@/app/[lang]/(main)/(overview)/page"
import { getDictionary } from "@/app/lib/i18n/dictionaries"
import { DashboardEntryBoundary } from "@/components/dashboard-entry-boundary"
import { WorkspaceOnboardingScreen } from "@/components/workspace-onboarding-screen"

type LayoutElementProps = {
  state: string
  signInHref: string
  copy: {
    signOut: string
    connectionError: { title: string }
    accessError: { title: string }
  }
  children?: ReactNode
}

function containsNode(node: ReactNode, target: ReactNode): boolean {
  if (node === target) return true
  return Children.toArray(node).some((child) => {
    if (child === target) return true
    if (!isValidElement(child)) return false
    return containsNode(
      (child.props as { children?: ReactNode }).children,
      target
    )
  })
}

vi.mock("@/components/app-sidebar", () => ({ AppSidebar: () => null }))
vi.mock("@/components/app-header", () => ({ AppHeader: () => null }))
vi.mock("@/components/personal-notes-quick-sheet", () => ({
  PersonalNotesQuickSheet: () => null,
}))
vi.mock("@/components/permission-provider", () => ({
  PermissionProvider: ({ children }: { children: React.ReactNode }) => children,
}))
vi.mock("@/components/workspace-switcher", () => ({
  WorkspaceSwitcher: () => null,
}))
vi.mock("@/components/ui/sidebar", () => ({
  SidebarInset: ({ children }: { children: React.ReactNode }) => (
    <main>{children}</main>
  ),
  SidebarProvider: ({ children }: { children: React.ReactNode }) => children,
}))
vi.mock(
  "@/app/[lang]/(main)/system-prompts/system-prompt-draft-provider",
  () => ({
    SystemPromptDraftProvider: ({ children }: { children: React.ReactNode }) =>
      children,
  })
)
vi.mock(
  "@/app/[lang]/(main)/ai-provider-configs/ai-provider-config-draft-provider",
  () => ({
    AiProviderConfigDraftProvider: ({
      children,
    }: {
      children: React.ReactNode
    }) => children,
  })
)

const dictionary = {
  auth: {
    signInRequired: "Sign in required",
    signOut: "Sign out",
    provisioningPendingTitle: "Setting up account",
    provisioningPendingDescription: "Please try again.",
    provisioningChecking: "Checking account status.",
    connectionErrorTitle: "Connection problem",
    connectionErrorDescription: "Try again.",
    accessErrorTitle: "Access could not be verified",
    accessErrorDescription: "Sign out to continue.",
    inactiveTitle: "Cannot access Signapse",
    inactiveDescription: "Sign out to continue.",
    account: "Account",
  },
  common: { retry: "Try again" },
  navigation: { toggleSidebar: "Toggle navigation" },
  workspace: {
    onboarding: {
      connectionTitle: "Could not load your workspaces",
      connectionDescription: "Retry to continue setup safely.",
      permissionTitle: "Workspace setup is unavailable",
      permissionDescription: "Workspace access is missing.",
    },
  },
  workspaceOverview: {
    noReadTitle: "You cannot read workspaces",
    noReadDescription: "Workspace read permission is missing.",
  },
}

describe("dashboard entry layout gate", () => {
  beforeEach(() => {
    auth.mockResolvedValue({ isAuthenticated: true })
    currentUser.mockResolvedValue(null)
    cookies.mockResolvedValue({ get: () => undefined })
    getRequestLocale.mockResolvedValue("vi")
    getServerDictionary.mockResolvedValue(dictionary)
    isDevAuthModeEnabled.mockReturnValue(false)
    isP0FixtureModeEnabled.mockReturnValue(false)
    getCurrentMe.mockReset()
    getCurrentPermissions.mockReset()
    getWorkspaceContext.mockReset()
    loadWorkspaceDataForCurrentContext.mockReset()
  })

  it.each(["pending", "connection-error", "access-error", "inactive"] as const)(
    "does not pass protected children to the UI while /me is %s",
    async (state) => {
      getCurrentDashboardEntry.mockResolvedValue({ kind: state })

      const result = (await Layout({
        children: <div>protected dashboard content</div>,
      })) as ReactElement<LayoutElementProps>

      expect(result.type).toBe(DashboardEntryBoundary)
      expect(result.props).toMatchObject({ state, signInHref: "/vi/sign-in" })
      expect(result.props.children).toBeUndefined()
      expect(result.props.copy.signOut).toBe("Sign out")
      expect(currentUser).not.toHaveBeenCalled()
      expect(getWorkspaceContext).not.toHaveBeenCalled()
    }
  )

  it("opens required fullscreen setup for an empty workspace list, including deep links", async () => {
    getCurrentDashboardEntry.mockResolvedValue({
      kind: "ready",
      profile: {
        id: 7,
        email: "user@example.com",
        firstName: "Ada",
        lastName: "Lovelace",
        currentWorkspace: null,
        permissions: [
          "workspace:read",
          "workspace:create",
          "watchlist:create",
          "watchlist:read",
          "asset:read",
        ],
      },
    })
    getWorkspaceContext.mockResolvedValue({
      status: "empty",
      workspaces: [],
      currentWorkspace: null,
    })
    currentUser.mockResolvedValue({
      imageUrl: "",
      fullName: "Ada Lovelace",
      username: null,
    })

    const child = <div>administration deep link</div>
    const result = (await Layout({
      children: child,
    })) as ReactElement<{
      signInHref: string
      canReadAssets: boolean
      children?: ReactNode
    }>

    expect(result.type).toBe(WorkspaceOnboardingScreen)
    expect(result.props.signInHref).toBe("/vi/sign-in")
    expect(result.props.canReadAssets).toBe(true)
    expect(result.props.children).toBeUndefined()
    expect(getWorkspaceContext).toHaveBeenCalledWith(true)
  })

  it("keeps workspace read errors retryable without rendering the app shell", async () => {
    getCurrentDashboardEntry.mockResolvedValue({
      kind: "ready",
      profile: { permissions: ["workspace:read"] },
    })
    getWorkspaceContext.mockResolvedValue({
      status: "error",
      workspaces: [],
      currentWorkspace: null,
    })

    const result = (await Layout({
      children: <div>protected dashboard content</div>,
    })) as ReactElement<LayoutElementProps>

    expect(result.type).toBe(DashboardEntryBoundary)
    expect(result.props.state).toBe("connection-error")
    expect(result.props.children).toBeUndefined()
    expect(result.props.copy.connectionError.title).toBe(
      "Could not load your workspaces"
    )
  })

  it("shows a workspace read permission state when the list is denied", async () => {
    getCurrentDashboardEntry.mockResolvedValue({
      kind: "ready",
      profile: { permissions: [] },
    })
    getWorkspaceContext.mockResolvedValue({
      status: "denied",
      workspaces: [],
      currentWorkspace: null,
    })

    const result = (await Layout({
      children: <div>protected dashboard content</div>,
    })) as ReactElement<LayoutElementProps>

    expect(result.type).toBe(DashboardEntryBoundary)
    expect(result.props.state).toBe("access-error")
    expect(result.props.children).toBeUndefined()
    expect(result.props.copy.accessError.title).toBe(
      "You cannot read workspaces"
    )
    expect(getWorkspaceContext).toHaveBeenCalledWith(false)
  })

  it("shows a permission state when setup capabilities are missing", async () => {
    getCurrentDashboardEntry.mockResolvedValue({
      kind: "ready",
      profile: { permissions: ["workspace:read"] },
    })
    getWorkspaceContext.mockResolvedValue({
      status: "empty",
      workspaces: [],
      currentWorkspace: null,
    })

    const result = (await Layout({
      children: <div>protected dashboard content</div>,
    })) as ReactElement<LayoutElementProps>

    expect(result.type).toBe(DashboardEntryBoundary)
    expect(result.props.state).toBe("access-error")
    expect(result.props.children).toBeUndefined()
    expect(result.props.copy.accessError.title).toBe(
      "Workspace setup is unavailable"
    )
  })

  it("keeps the normal app shell for a confirmed existing current workspace", async () => {
    const workspace = {
      id: 8,
      name: "Research",
      currentWorkspace: true,
      createdDate: "2026-01-01T00:00:00Z",
      lastModifiedDate: "2026-01-01T00:00:00Z",
    }
    getCurrentDashboardEntry.mockResolvedValue({
      kind: "ready",
      profile: {
        permissions: [
          "workspace:read",
          "workspace:create",
          "watchlist:create",
          "watchlist:read",
          "asset:read",
        ],
      },
    })
    getWorkspaceContext.mockResolvedValue({
      status: "ready",
      workspaces: [workspace],
      currentWorkspace: workspace,
    })

    const child = <div>protected dashboard content</div>
    const result = (await Layout({
      children: child,
    })) as ReactElement<LayoutElementProps>

    expect(result.type).toBe(DashboardEntryBoundary)
    expect(result.props.state).toBe("ready")
    expect(containsNode(result.props.children, child)).toBe(true)
  })

  it.each(["vi", "en"] as const)(
    "provides a localized focusable dashboard heading before data loads (%s)",
    async (locale) => {
      getRequestLocale.mockResolvedValue(locale)

      const page = (await DashboardPage()) as ReactElement<{
        children?: ReactNode
      }>
      const heading = Children.toArray(page.props.children).find(
        (child) => isValidElement(child) && child.type === "h1"
      )

      expect(isValidElement(heading)).toBe(true)
      if (!isValidElement(heading)) throw new Error("Dashboard heading missing")

      const headingProps = heading.props as {
        children?: ReactNode
        className?: string
        tabIndex?: number
      }
      const dictionary = await getDictionary(locale)

      expect(headingProps).toMatchObject({
        children: dictionary.navigation.overview,
        tabIndex: -1,
      })
      expect(headingProps.className).toContain("sr-only")
    }
  )
})
