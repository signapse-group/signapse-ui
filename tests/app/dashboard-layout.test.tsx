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
  getRequestLocale,
  getServerDictionary,
  getMyWorkspaces,
  isDevAuthModeEnabled,
  isP0FixtureModeEnabled,
} = vi.hoisted(() => ({
  auth: vi.fn(),
  currentUser: vi.fn(),
  cookies: vi.fn(),
  getCurrentDashboardEntry: vi.fn(),
  getCurrentMe: vi.fn(),
  getCurrentPermissions: vi.fn(),
  getRequestLocale: vi.fn(),
  getServerDictionary: vi.fn(),
  getMyWorkspaces: vi.fn(),
  isDevAuthModeEnabled: vi.fn(),
  isP0FixtureModeEnabled: vi.fn(),
}))

vi.mock("@clerk/nextjs/server", () => ({ auth, currentUser }))
vi.mock("next/headers", () => ({ cookies }))
vi.mock("@/app/api/workspaces/action", () => ({ getMyWorkspaces }))
vi.mock("@/app/lib/dev-auth-mode", () => ({
  getDevAuthUser: () => ({ id: "dev", imageUrl: "", fullName: "Dev", username: "dev" }),
  isDevAuthModeEnabled,
  isP0FixtureModeEnabled,
}))
vi.mock("@/app/lib/i18n/server", () => ({ getRequestLocale, getServerDictionary }))
vi.mock("@/app/lib/permissions-server", () => ({
  getCurrentDashboardEntry,
  getCurrentMe,
  getCurrentPermissions,
}))
vi.mock("@/components/protected-ai-assistant", () => ({
  ProtectedAiAssistant: () => null,
}))

import Layout from "@/app/[lang]/(main)/layout"
import DashboardPage from "@/app/[lang]/(main)/dashboard/page"
import { getDictionary } from "@/app/lib/i18n/dictionaries"
import { DashboardEntryBoundary } from "@/components/dashboard-entry-boundary"

type LayoutElementProps = {
  state: string
  signInHref: string
  copy: { signOut: string }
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
vi.mock("@/components/workspace-switcher", () => ({ WorkspaceSwitcher: () => null }))
vi.mock("@/components/ui/sidebar", () => ({
  SidebarInset: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
  SidebarProvider: ({ children }: { children: React.ReactNode }) => children,
}))
vi.mock(
  "@/app/[lang]/(main)/system-prompts/system-prompt-draft-provider",
  () => ({ SystemPromptDraftProvider: ({ children }: { children: React.ReactNode }) => children })
)
vi.mock(
  "@/app/[lang]/(main)/ai-provider-configs/ai-provider-config-draft-provider",
  () => ({ AiProviderConfigDraftProvider: ({ children }: { children: React.ReactNode }) => children })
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
    getMyWorkspaces.mockReset()
    getCurrentMe.mockReset()
    getCurrentPermissions.mockReset()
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
      expect(getMyWorkspaces).not.toHaveBeenCalled()
    }
  )

  it("renders the dashboard with an empty permission list from a valid /me profile", async () => {
    getCurrentDashboardEntry.mockResolvedValue({
      kind: "ready",
      profile: {
        id: 7,
        email: "user@example.com",
        firstName: "Ada",
        lastName: "Lovelace",
        currentWorkspace: null,
        permissions: [],
      },
    })
    currentUser.mockResolvedValue({ imageUrl: "", fullName: "Ada Lovelace", username: null })

    const child = <div>protected dashboard content</div>
    const result = (await Layout({
      children: child,
    })) as ReactElement<LayoutElementProps>

    expect(result.type).toBe(DashboardEntryBoundary)
    expect(result.props.state).toBe("ready")
    expect(containsNode(result.props.children, child)).toBe(true)
    expect(getMyWorkspaces).not.toHaveBeenCalled()
    expect(getCurrentMe).not.toHaveBeenCalled()
    expect(getCurrentPermissions).not.toHaveBeenCalled()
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
      expect(headingProps.className).toContain("focus-visible:outline")
    }
  )
})
