import { auth, currentUser } from "@clerk/nextjs/server"

import type { ReactNode } from "react"

import {
  getDevAuthUser,
  isDevAuthModeEnabled,
  isP0FixtureModeEnabled,
} from "@/app/lib/dev-auth-mode"
import { getRequestLocale, getServerDictionary } from "@/app/lib/i18n/server"
import { PERSONAL_NOTE_READ_PERMISSION } from "@/app/lib/personal-notes/permissions"
import { hasPermission } from "@/app/lib/permissions"
import {
  getCurrentDashboardEntry,
  getCurrentMe,
  getCurrentPermissions,
} from "@/app/lib/permissions-server"
import { withLocalePath } from "@/app/lib/i18n/routing"
import { getWorkspaceContext } from "@/app/lib/workspaces/current"
import { AppHeader } from "@/components/app-header"
import { AppSidebar } from "@/components/app-sidebar"
import { DashboardEntryBoundary } from "@/components/dashboard-entry-boundary"
import { LocalizedLink } from "@/components/localized-link"
import { PermissionProvider } from "@/components/permission-provider"
import { PersonalNotesQuickSheet } from "@/components/personal-notes-quick-sheet"
import { ProtectedAiAssistant } from "@/components/protected-ai-assistant"
import { WorkspaceOnboardingScreen } from "@/components/workspace-onboarding-screen"
import { RouteFocusManager } from "./route-focus-manager"
import { AiProviderConfigDraftProvider } from "./ai-provider-configs/ai-provider-config-draft-provider"
import { SystemPromptDraftProvider } from "./system-prompts/system-prompt-draft-provider"
import { SignalEngineSendProvider } from "./market-charts/signal-engine-send-context"
import { canAccessMarketChartWorkbench } from "@/app/lib/market-charts/permissions"
import { AlertInbox } from "./market-charts/alerts/history/inbox"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { WorkspaceSwitcher } from "@/components/workspace-switcher"

export default async function Layout({
  children,
}: Readonly<{
  children: ReactNode
}>) {
  const devAuthMode = isDevAuthModeEnabled()
  const p0FixtureMode = isP0FixtureModeEnabled()
  const { isAuthenticated } = devAuthMode
    ? { isAuthenticated: true }
    : await auth()
  const [locale, dictionary] = await Promise.all([
    getRequestLocale(),
    getServerDictionary(),
  ])

  if (!isAuthenticated) {
    return <div>{dictionary.auth.signInRequired}</div>
  }

  const entry = await getCurrentDashboardEntry()
  const entryCopy = {
    pending: {
      title: dictionary.auth.provisioningPendingTitle,
      description: dictionary.auth.provisioningPendingDescription,
    },
    connectionError: {
      title: dictionary.auth.connectionErrorTitle,
      description: dictionary.auth.connectionErrorDescription,
    },
    accessError: {
      title: dictionary.auth.accessErrorTitle,
      description: dictionary.auth.accessErrorDescription,
    },
    inactive: {
      title: dictionary.auth.inactiveTitle,
      description: dictionary.auth.inactiveDescription,
    },
    checking: dictionary.auth.provisioningChecking,
    retry: dictionary.common.retry,
    signOut: dictionary.auth.signOut,
  }
  const signInHref = withLocalePath("/sign-in", locale)

  if (entry.kind !== "ready" && entry.kind !== "dev-bypass") {
    return (
      <DashboardEntryBoundary
        state={entry.kind}
        signInHref={signInHref}
        copy={entryCopy}
      />
    )
  }

  const [user, profile, permissions] = await Promise.all([
    devAuthMode ? Promise.resolve(null) : currentUser(),

    entry.kind === "ready" ? Promise.resolve(entry.profile) : getCurrentMe(),
    entry.kind === "ready"
      ? Promise.resolve(entry.profile.permissions)
      : getCurrentPermissions(),
  ])
  const simpleUser = devAuthMode
    ? getDevAuthUser()
    : user
      ? {
          imageUrl: user.imageUrl,
          fullName: user.fullName,
          username: user.username,
        }
      : null

  const profileName = [profile?.lastName?.trim(), profile?.firstName?.trim()]
    .filter(Boolean)
    .join(" ")
  const sidebarUser = {
    imageUrl: simpleUser?.imageUrl ?? "",
    fullName: profileName || dictionary.auth.account,
    username: simpleUser?.username ?? null,
  }
  const canReadWorkspace = hasPermission(permissions, "workspace:read")
  const canReadNotes = hasPermission(permissions, PERSONAL_NOTE_READ_PERMISSION)
  const workspaceContext = await getWorkspaceContext(canReadWorkspace)

  if (workspaceContext.status === "error") {
    return (
      <DashboardEntryBoundary
        state="connection-error"
        signInHref={signInHref}
        copy={{
          ...entryCopy,
          connectionError: {
            title: dictionary.workspace.onboarding.connectionTitle,
            description: dictionary.workspace.onboarding.connectionDescription,
          },
        }}
      />
    )
  }

  if (workspaceContext.status === "denied") {
    return (
      <DashboardEntryBoundary
        state="access-error"
        signInHref={signInHref}
        copy={{
          ...entryCopy,
          accessError: {
            title: dictionary.workspaceOverview.noReadTitle,
            description: dictionary.workspaceOverview.noReadDescription,
          },
        }}
      />
    )
  }

  if (workspaceContext.status === "empty") {
    const canReadAssets = hasPermission(permissions, "asset:read")
    const canReadWatchlist = hasPermission(permissions, "watchlist:read")
    const canCreateInitialWorkspace =
      hasPermission(permissions, "workspace:create") &&
      hasPermission(permissions, "watchlist:create") &&
      canReadWatchlist &&
      canReadAssets

    if (!canCreateInitialWorkspace) {
      return (
        <DashboardEntryBoundary
          state="access-error"
          signInHref={signInHref}
          copy={{
            ...entryCopy,
            accessError: {
              title: dictionary.workspace.onboarding.permissionTitle,
              description:
                dictionary.workspace.onboarding.permissionDescription,
            },
          }}
        />
      )
    }

    return (
      <WorkspaceOnboardingScreen
        signInHref={signInHref}
        canReadAssets={canReadAssets}
      />
    )
  }

  const currentWorkspace = workspaceContext.currentWorkspace
  const assistantDisplayName =
    simpleUser?.fullName ?? simpleUser?.username ?? null

  return (
    <DashboardEntryBoundary
      state="ready"
      signInHref={signInHref}
      copy={entryCopy}
    >
      <SidebarProvider>
        <PermissionProvider permissions={permissions}>
          {profile?.id &&
          currentWorkspace &&
          canAccessMarketChartWorkbench(permissions) ? (
            <AlertInbox
              key={profile.id + ":" + currentWorkspace.id}
              userId={profile.id}
              workspaceId={currentWorkspace.id}
              workspace={currentWorkspace.name}
              lang={locale}
            />
          ) : null}
          <LocalizedLink
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-foreground focus:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
          >
            {dictionary.navigation.skipToMainContent}
          </LocalizedLink>
          <AppSidebar
            user={sidebarUser}
            isAuthenticated={isAuthenticated}
            permissions={permissions}
            isP0FixtureMode={p0FixtureMode}
          />
          <SidebarInset className="min-w-0">
            <RouteFocusManager />
            <AppHeader
              toggleLabel={dictionary.navigation.toggleSidebar}
              workspace={
                <WorkspaceSwitcher
                  workspaceContext={workspaceContext}
                  canReadWorkspace={canReadWorkspace}
                  canCreateWorkspace={hasPermission(
                    permissions,
                    "workspace:create"
                  )}
                  canRenameWorkspace={hasPermission(
                    permissions,
                    "workspace:update"
                  )}
                  canReadAsset={hasPermission(permissions, "asset:read")}
                  canReadWatchlist={hasPermission(
                    permissions,
                    "watchlist:read"
                  )}
                  canCreateWatchlist={hasPermission(
                    permissions,
                    "watchlist:create"
                  )}
                  canDeleteWatchlist={hasPermission(
                    permissions,
                    "watchlist:delete"
                  )}
                  className="w-full min-w-0 md:w-auto"
                />
              }
              notes={
                canReadNotes ? (
                  <PersonalNotesQuickSheet
                    apiBaseUrl={process.env.API_BASE_URL}
                  />
                ) : null
              }
            />
            <div
              id="main-content"
              tabIndex={-1}
              className="flex min-h-0 flex-1 flex-col gap-4 px-5 pt-5 pb-6 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring has-[>[data-full-canvas]]:pb-0 md:pb-8"
            >
              <SystemPromptDraftProvider>
                <AiProviderConfigDraftProvider>
                  <SignalEngineSendProvider>
                    {children}
                  </SignalEngineSendProvider>
                </AiProviderConfigDraftProvider>
              </SystemPromptDraftProvider>
            </div>
          </SidebarInset>
          <ProtectedAiAssistant
            displayName={assistantDisplayName}
            workspaceId={currentWorkspace?.id ?? null}
          />
        </PermissionProvider>
      </SidebarProvider>
    </DashboardEntryBoundary>
  )
}
