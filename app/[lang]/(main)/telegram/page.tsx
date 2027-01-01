import { redirect } from "next/navigation"
import { Suspense } from "react"

import {
  getLanguages,
  getSystemDefaultLanguage,
} from "@/app/api/languages/action"
import {
  getTelegramBotConnections,
  getTelegramDestinations,
  getTelegramFeatureSettings,
  getTelegramMarketAnalysisSchedules,
} from "@/app/api/telegram/action"
import { getAllWorkspaceWatchlistAssets } from "@/app/api/watchlists/action"
import { withLocalePath } from "@/app/lib/i18n/routing"
import { getRequestLocale, getServerDictionary } from "@/app/lib/i18n/server"
import { hasPermission } from "@/app/lib/permissions"
import { canAccessMarketChartWorkbench } from "@/app/lib/market-charts/permissions"
import type { PriceScope } from "./price-alert-action"
import {
  getCurrentMe,
  getCurrentPermissions,
  getCurrentWorkspaceSummary,
} from "@/app/lib/permissions-server"
import {
  canAccessTelegramConfiguration,
  TELEGRAM_BOT_CONNECTION_CREATE_PERMISSION,
  getTelegramManageAccess,
  getTelegramScheduleActionAccess,
  getTelegramSectionAccess,
  getTelegramTemplateAccess,
} from "@/app/lib/telegram/permissions"
import { getActiveWorkspaceForCurrentUser } from "@/app/lib/workspaces/current"
import { AccessDenied } from "@/components/access-denied"

import {
  TelegramConfigurationPage,
  TelegramConfigurationSkeleton,
} from "./telegram-configuration"

const WATCHLIST_ASSET_SEARCH = {
  page: 0,
  size: 2000,
  sort: [],
}

function loadSection<T>(
  load: (() => Promise<T>) | undefined,
  fallback: T
): Promise<{ data: T; error: boolean }> {
  if (!load) return Promise.resolve({ data: fallback, error: false })

  return Promise.resolve()
    .then(load)
    .then((data) => ({ data, error: false }))
    .catch(() => ({ data: fallback, error: true }))
}

export default async function TelegramPage() {
  const [permissions, dictionary] = await Promise.all([
    getCurrentPermissions(),
    getServerDictionary(),
  ])
  const sectionAccess = getTelegramSectionAccess(permissions)
  const manageAccess = getTelegramManageAccess(permissions)
  const scheduleActions = getTelegramScheduleActionAccess(permissions)
  const canCreateBotConnections = hasPermission(
    permissions,
    TELEGRAM_BOT_CONNECTION_CREATE_PERMISSION
  )

  const templateLibraryHref = getTelegramTemplateAccess(permissions).read
    ? "/telegram/templates"
    : undefined
  if (!canAccessTelegramConfiguration(permissions)) {
    if (templateLibraryHref) {
      redirect(withLocalePath(templateLibraryHref, await getRequestLocale()))
    }
    return (
      <AccessDenied
        description={dictionary.telegram.readDenied}
        permission="telegram-bot-connection:read"
      />
    )
  }

  const priceAccess = canAccessMarketChartWorkbench(permissions)
  const owner =
    priceAccess ||
    scheduleActions.create ||
    scheduleActions.update ||
    (sectionAccess.schedules &&
      hasPermission(permissions, "telegram-template:use"))
      ? await getCurrentMe()
      : null
  const priceScope = !priceAccess
    ? undefined
    : owner?.id && owner.currentWorkspace
      ? {
          userId: owner.id,
          workspaceId: owner.currentWorkspace.id,
          name: owner.currentWorkspace.name,
        }
      : null
  return (
    <Suspense
      fallback={
        <TelegramConfigurationSkeleton
          priceAccess={priceAccess}
          sectionAccess={sectionAccess}
          canCreateBotConnections={canCreateBotConnections}
          canManageDestinations={manageAccess.destinations}
        />
      }
    >
      <TelegramConfigurationContent
        templateOwner={
          owner?.id ? { accountId: owner.id, permissions } : undefined
        }
        templateLibraryHref={templateLibraryHref}
        priceScope={priceScope}
        sectionAccess={sectionAccess}
        manageAccess={manageAccess}
        scheduleActions={scheduleActions}
        canReadWorkspace={hasPermission(permissions, "workspace:read")}
        canCreateBotConnections={canCreateBotConnections}
      />
    </Suspense>
  )
}

async function TelegramConfigurationContent({
  templateOwner,
  templateLibraryHref,
  priceScope,
  sectionAccess,
  manageAccess,
  scheduleActions,
  canReadWorkspace,
  canCreateBotConnections,
}: {
  priceScope?: (PriceScope & { name: string }) | null
  templateLibraryHref?: string
  templateOwner?: { accountId: number; permissions: string[] }
  sectionAccess: ReturnType<typeof getTelegramSectionAccess>
  manageAccess: ReturnType<typeof getTelegramManageAccess>
  scheduleActions: ReturnType<typeof getTelegramScheduleActionAccess>
  canReadWorkspace: boolean
  canCreateBotConnections: boolean
}) {
  const currentWorkspacePromise = loadSection(
    canReadWorkspace ? () => getActiveWorkspaceForCurrentUser() : undefined,
    null
  )
  const currentWorkspaceSummaryPromise = loadSection(
    sectionAccess.signalEngineRouting
      ? () => getCurrentWorkspaceSummary()
      : undefined,
    null
  )
  const signalEngineWorkspacePromise = Promise.all([
    currentWorkspacePromise,
    currentWorkspaceSummaryPromise,
  ]).then(([workspace, summary]) => ({
    data: workspace.data ?? summary.data,
    error:
      sectionAccess.signalEngineRouting &&
      workspace.data === null &&
      summary.data === null &&
      (workspace.error || summary.error),
  }))
  const economicCalendarWorkspacePromise = currentWorkspacePromise.then(
    ({ data: currentWorkspace }) =>
      loadSection(
        sectionAccess.economicCalendarRouting
          ? async () => currentWorkspace ?? (await getCurrentWorkspaceSummary())
          : undefined,
        null
      )
  )
  const botConnectionsPromise = loadSection(
    sectionAccess.botConnections
      ? () => getTelegramBotConnections()
      : undefined,
    []
  )
  const destinationsPromise = loadSection(
    sectionAccess.destinations ? () => getTelegramDestinations() : undefined,
    []
  )
  const featureSettingsPromise = loadSection(
    sectionAccess.marketNewsRouting
      ? () => getTelegramFeatureSettings({ featureKey: "MARKET_NEWS_ALERT" })
      : undefined,
    []
  )
  const signalEngineSettingsPromise = signalEngineWorkspacePromise.then(
    ({ data: signalEngineWorkspace, error: workspaceError }) =>
      loadSection(
        sectionAccess.signalEngineRouting && signalEngineWorkspace
          ? () =>
              getTelegramFeatureSettings({
                workspaceId: signalEngineWorkspace.id,
                featureKey: "SIGNAL_ENGINE",
              })
          : undefined,
        []
      ).then((settings) => ({
        ...settings,
        error:
          settings.error ||
          (sectionAccess.signalEngineRouting && workspaceError),
      }))
  )
  const economicCalendarSettingsPromise = economicCalendarWorkspacePromise.then(
    ({ data: economicCalendarWorkspace, error: workspaceError }) =>
      loadSection(
        sectionAccess.economicCalendarRouting && economicCalendarWorkspace
          ? () =>
              getTelegramFeatureSettings({
                workspaceId: economicCalendarWorkspace.id,
                featureKey: "ECONOMIC_CALENDAR_ALERT",
              })
          : undefined,
        []
      ).then((settings) => ({
        ...settings,
        error:
          settings.error ||
          (sectionAccess.economicCalendarRouting &&
            (workspaceError || economicCalendarWorkspace === null)),
      }))
  )
  const schedulesPromise = loadSection(
    sectionAccess.schedules
      ? () => getTelegramMarketAnalysisSchedules()
      : undefined,
    []
  )
  const languagesPromise = loadSection(
    priceScope ||
      sectionAccess.schedules ||
      sectionAccess.marketNewsRouting ||
      sectionAccess.economicCalendarRouting ||
      sectionAccess.signalEngineRouting ||
      scheduleActions.create ||
      scheduleActions.update
      ? () => getLanguages()
      : undefined,
    { currentLanguage: "vi", preferredLanguage: null, languages: [] }
  )
  const defaultOutputLanguagePromise = languagesPromise.then(
    async (catalog) => {
      if (!sectionAccess.signalEngineRouting || catalog.error) return null

      const systemDefault = await loadSection(getSystemDefaultLanguage, null)
      return systemDefault.data
    }
  )
  const watchlistAssetsPromise = currentWorkspacePromise.then(
    ({ data: currentWorkspace }) =>
      loadSection(
        sectionAccess.watchlistAssets && currentWorkspace
          ? () => getAllWorkspaceWatchlistAssets(WATCHLIST_ASSET_SEARCH)
          : undefined,
        []
      )
  )

  const [
    currentWorkspaceResult,
    economicCalendarWorkspaceResult,
    botConnectionsResult,
    destinationsResult,
    featureSettingsResult,
    signalEngineWorkspaceResult,
    signalEngineSettingsResult,
    economicCalendarSettingsResult,
    schedulesResult,
    watchlistAssetsResult,
    languagesResult,
    defaultOutputLanguageIsoCode,
  ] = await Promise.all([
    currentWorkspacePromise,
    economicCalendarWorkspacePromise,
    botConnectionsPromise,
    destinationsPromise,
    featureSettingsPromise,
    signalEngineWorkspacePromise,
    signalEngineSettingsPromise,
    economicCalendarSettingsPromise,
    schedulesPromise,
    watchlistAssetsPromise,
    languagesPromise,
    defaultOutputLanguagePromise,
  ])

  return (
    <TelegramConfigurationPage
      templateOwner={templateOwner}
      templateLibraryHref={templateLibraryHref}
      priceScope={priceScope}
      data={{
        botConnections: botConnectionsResult.data,
        destinations: destinationsResult.data,
        destinationsLoadError: destinationsResult.error,
        featureSettings: featureSettingsResult.data,
        featureSettingsLoadError: featureSettingsResult.error,
        signalEngineSettings: signalEngineSettingsResult.data,
        signalEngineWorkspace: signalEngineWorkspaceResult.data,
        signalEngineLoadError:
          signalEngineWorkspaceResult.error || signalEngineSettingsResult.error,
        economicCalendarSettings: economicCalendarSettingsResult.data,
        economicCalendarWorkspace: economicCalendarWorkspaceResult.data,
        economicCalendarLoadError: economicCalendarSettingsResult.error,
        schedules: schedulesResult.data,
        currentWorkspace: currentWorkspaceResult.data,
        watchlistAssets: watchlistAssetsResult.data,
        languages: languagesResult.data.languages,
        defaultOutputLanguageIsoCode,
        languageCatalogError: languagesResult.error,
        scheduleLoadError: schedulesResult.error,
        botConnectionsLoadError: botConnectionsResult.error,
        currentWorkspaceLoadError: currentWorkspaceResult.error,
        watchlistAssetsLoadError: watchlistAssetsResult.error,
        sectionAccess,
        manageAccess,
        scheduleActions,
      }}
      canCreateBotConnections={canCreateBotConnections}
    />
  )
}
