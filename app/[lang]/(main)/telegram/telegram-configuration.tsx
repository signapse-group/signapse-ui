"use client"

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useTransition,
  type Dispatch,
  type SetStateAction,
} from "react"
import { formatDateTime } from "@/app/lib/i18n/format"
import { Badge } from "@/components/ui/badge"
import { useScheduleAccess, type ScheduleOwner } from "./schedule-access"
import { hasPermission } from "@/app/lib/permissions"
import { useRouter } from "next/navigation"
import {
  Activity,
  CalendarClock,
  Clock,
  FileText,
  GlobeIcon,
  Library,
  Newspaper,
  Trash2,
  X,
} from "lucide-react"
import { toast } from "sonner"

import {
  deleteTelegramMarketAnalysisSchedule,
  getTelegramFeatureSettings,
  updateTelegramFeatureSetting,
} from "@/app/api/telegram/action"
import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
import { useLocalization } from "@/app/lib/i18n/provider"
import { isSelectableLanguage } from "@/app/lib/languages/definitions"
import type { LanguageResponse } from "@/app/lib/languages/definitions"
import {
  TelegramBotConnectionResponse,
  TelegramConfigurationData,
  TelegramDestinationResponse,
  TelegramFeatureKey,
  TelegramFeatureSettingResponse,
  TelegramMarketAnalysisScheduleResponse,
  getUpdateTelegramFeatureSettingSchema,
} from "@/app/lib/telegram/definitions"
import { getTimezoneGroups } from "@/app/lib/telegram/timezones"
import {
  AppListTable,
  AppListTableEmptyState,
  AppListTableHead,
  AppListTableHeaderRow,
} from "@/components/app-list-table"
import { LocalizedLink } from "@/components/localized-link"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Combobox,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
} from "@/components/ui/combobox"
import {
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { AppSwitchBadge } from "@/components/app-switch-badge"
import { Switch } from "@/components/ui/switch"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field"
import { InputGroupAddon } from "@/components/ui/input-group"
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { BotConnectionsCard } from "./telegram-bot-connections"
import { DestinationsCard } from "./telegram-destinations"
import {
  CreateTelegramScheduleDialog,
  UpdateTelegramScheduleDialog,
} from "./telegram-schedule-form"
import { TelegramSignalEnginePreview } from "./telegram-signal-engine-preview"
import {
  RouteDestination,
  previewActions,
  previewFields,
} from "./telegram-route-controls"
import { PriceAlertRoute } from "./price-alert-route"
import type { PriceScope } from "./price-alert-action"
import {
  ActionConfirmDialog,
  AccessLimitedRow,
  getDestinationLabel,
  SectionReadError,
  SectionHeader,
  StatusBadge,
} from "./telegram-configuration-shared"

type RouteDefinition = {
  featureKey: TelegramFeatureKey
  label: string
}

type FeatureRouteView = RouteDefinition & {
  setting?: TelegramFeatureSettingResponse
  loadError?: boolean
  readbackUnverified?: boolean
}

type UnverifiedRouteUpdate = {
  featureKey: FeatureRouteView["featureKey"]
  workspaceId: number
  routeAtUpdate: FeatureRouteView
  outcomeUnknown?: boolean
  observedReadback?: TelegramFeatureSettingResponse | null
}

function isUpdateReadbackUnverified(
  route: FeatureRouteView,
  workspaceId: number | undefined,
  update: UnverifiedRouteUpdate | null
) {
  return Boolean(
    update &&
    (route.loadError ||
      route.readbackUnverified ||
      workspaceId !== update.workspaceId ||
      (update.outcomeUnknown
        ? update.observedReadback === undefined ||
          JSON.stringify(route.setting ?? null) !==
            JSON.stringify(update.observedReadback)
        : route.setting === update.routeAtUpdate.setting ||
          route.setting?.featureKey !== update.featureKey ||
          route.setting?.workspaceId !== update.workspaceId))
  )
}

const DEFAULT_FEATURE_LANGUAGE_VALUE = "__default__"
const TELEGRAM_CONFIGURATION_LAYOUT_CLASS =
  "grid w-full min-w-0 gap-6 min-[1440px]:grid-cols-[minmax(0,1.5fr)_minmax(22rem,1fr)] min-[1024px]:grid-cols-[minmax(0,1.24fr)_minmax(20rem,1fr)]"

function getRouteDefinitions(dictionary: Dictionary): RouteDefinition[] {
  const routes = dictionary.telegram.routeDefinitions

  return [
    {
      featureKey: "ECONOMIC_CALENDAR_ALERT",
      label: routes.ECONOMIC_CALENDAR_ALERT.label,
    },
    {
      featureKey: "MARKET_NEWS_ALERT",
      label: routes.MARKET_NEWS_ALERT.label,
    },
    {
      featureKey: "SIGNAL_ENGINE",
      label: routes.SIGNAL_ENGINE.label,
    },
  ]
}

function isCompleteMarketNewsSetting(setting: TelegramFeatureSettingResponse) {
  return (
    setting.featureKey === "MARKET_NEWS_ALERT" &&
    typeof setting.workspaceId === "number" &&
    typeof setting.enabled === "boolean"
  )
}

function isCompleteEconomicCalendarSetting(
  setting: TelegramFeatureSettingResponse,
  workspaceId: number
) {
  return (
    setting.featureKey === "ECONOMIC_CALENDAR_ALERT" &&
    setting.workspaceId === workspaceId &&
    typeof setting.id === "number" &&
    typeof setting.enabled === "boolean" &&
    typeof setting.timezone === "string" &&
    Boolean(setting.timezone.trim()) &&
    (setting.outputLanguage === null ||
      Boolean(setting.outputLanguage?.isoCode?.trim())) &&
    !(setting.enabled && setting.destination === null)
  )
}

function isCompleteSignalEngineSetting(
  setting: TelegramFeatureSettingResponse,
  workspaceId: number
) {
  return (
    setting.featureKey === "SIGNAL_ENGINE" &&
    setting.workspaceId === workspaceId &&
    typeof setting.id === "number" &&
    typeof setting.enabled === "boolean" &&
    (setting.outputLanguage === null ||
      Boolean(setting.outputLanguage?.isoCode?.trim())) &&
    !(setting.enabled && setting.destination === null)
  )
}

export function TelegramConfigurationPage({
  templateOwner,
  priceScope,
  data,
  templateLibraryHref,
  canCreateBotConnections = false,
}: {
  templateLibraryHref?: string
  templateOwner?: ScheduleOwner
  priceScope?: (PriceScope & { name: string }) | null
  data: TelegramConfigurationData
  canCreateBotConnections?: boolean
}) {
  const { dictionary } = useLocalization()
  const [unverifiedSignalEngineUpdates, setUnverifiedSignalEngineUpdates] =
    useState<Record<number, UnverifiedRouteUpdate>>({})
  const featureSettings = data.currentWorkspace
    ? data.featureSettings.filter(
        (setting) => setting.workspaceId === data.currentWorkspace?.id
      )
    : data.sectionAccess.marketNewsRouting
      ? data.featureSettings.filter(
          (setting) => setting.featureKey === "MARKET_NEWS_ALERT"
        )
      : []
  const economicCalendarRoute = getRouteDefinitions(dictionary).find(
    (route) => route.featureKey === "ECONOMIC_CALENDAR_ALERT"
  )
  const signalEngineRoute = getRouteDefinitions(dictionary).find(
    (route) => route.featureKey === "SIGNAL_ENGINE"
  )
  const signalEngineSettings = data.signalEngineSettings.filter(
    (setting) =>
      setting.featureKey === "SIGNAL_ENGINE" &&
      setting.workspaceId === data.signalEngineWorkspace?.id
  )
  const singleSignalEngineSetting =
    signalEngineSettings.length === 1 ? signalEngineSettings[0] : undefined
  const hasUnidentifiedSignalEngineSetting =
    data.signalEngineSettings.some(
      (setting) =>
        setting.featureKey !== "SIGNAL_ENGINE" ||
        setting.workspaceId !== data.signalEngineWorkspace?.id
    ) || signalEngineSettings.length > 1
  const signalEngineRouteView: FeatureRouteView | null =
    data.sectionAccess.signalEngineRouting && signalEngineRoute
      ? {
          ...signalEngineRoute,
          setting:
            data.signalEngineWorkspace && !hasUnidentifiedSignalEngineSetting
              ? singleSignalEngineSetting
              : undefined,
          loadError:
            data.signalEngineLoadError || data.signalEngineWorkspace === null,
          readbackUnverified:
            !data.signalEngineLoadError &&
            data.signalEngineWorkspace !== null &&
            (hasUnidentifiedSignalEngineSetting ||
              (singleSignalEngineSetting !== undefined &&
                !isCompleteSignalEngineSetting(
                  singleSignalEngineSetting,
                  data.signalEngineWorkspace.id
                ))),
        }
      : null
  const signalEngineWorkspaceId = data.signalEngineWorkspace?.id
  const signalEngineUpdateForWorkspace = signalEngineWorkspaceId
    ? (unverifiedSignalEngineUpdates[signalEngineWorkspaceId] ?? null)
    : null
  const setUnverifiedSignalEngineUpdate: Dispatch<
    SetStateAction<UnverifiedRouteUpdate | null>
  > = (update) => {
    if (!signalEngineWorkspaceId) return
    setUnverifiedSignalEngineUpdates((current) => {
      const previous = current[signalEngineWorkspaceId] ?? null
      const next = typeof update === "function" ? update(previous) : update
      if (next === previous) return current
      if (next) return { ...current, [signalEngineWorkspaceId]: next }
      const remaining = { ...current }
      delete remaining[signalEngineWorkspaceId]
      return remaining
    })
  }
  const signalEngineUpdateUnverified = Boolean(
    signalEngineRouteView &&
    (signalEngineUpdateForWorkspace?.outcomeUnknown ||
      isUpdateReadbackUnverified(
        signalEngineRouteView,
        data.signalEngineWorkspace?.id,
        signalEngineUpdateForWorkspace
      ))
  )
  if (signalEngineUpdateForWorkspace && !signalEngineUpdateUnverified) {
    setUnverifiedSignalEngineUpdate(null)
  }
  const economicCalendarSettings = data.economicCalendarSettings.filter(
    (setting) =>
      setting.featureKey === "ECONOMIC_CALENDAR_ALERT" &&
      setting.workspaceId === data.economicCalendarWorkspace?.id
  )
  const singleEconomicCalendarSetting =
    economicCalendarSettings.length === 1
      ? economicCalendarSettings[0]
      : undefined
  const hasUnidentifiedEconomicCalendarSetting =
    data.economicCalendarSettings.some(
      (setting) =>
        setting.featureKey !== "ECONOMIC_CALENDAR_ALERT" ||
        setting.workspaceId !== data.economicCalendarWorkspace?.id
    ) || economicCalendarSettings.length > 1
  const economicCalendarRouteView: FeatureRouteView | null =
    data.sectionAccess.economicCalendarRouting && economicCalendarRoute
      ? {
          ...economicCalendarRoute,
          setting: !hasUnidentifiedEconomicCalendarSetting
            ? singleEconomicCalendarSetting
            : undefined,
          loadError:
            data.economicCalendarLoadError ||
            data.economicCalendarWorkspace === null,
          readbackUnverified:
            !data.economicCalendarLoadError &&
            data.economicCalendarWorkspace !== null &&
            (hasUnidentifiedEconomicCalendarSetting ||
              (singleEconomicCalendarSetting !== undefined &&
                !isCompleteEconomicCalendarSetting(
                  singleEconomicCalendarSetting,
                  data.economicCalendarWorkspace.id
                ))),
        }
      : null
  const hasUnidentifiedMarketNewsSetting =
    data.sectionAccess.marketNewsRouting &&
    data.featureSettings.some((setting) => {
      const mayBelongToCurrentWorkspace =
        !data.currentWorkspace ||
        setting.workspaceId == null ||
        setting.workspaceId === data.currentWorkspace.id

      return (
        mayBelongToCurrentWorkspace &&
        (setting.featureKey === undefined ||
          (data.currentWorkspace != null &&
            setting.featureKey === "MARKET_NEWS_ALERT" &&
            setting.workspaceId == null))
      )
    })
  const schedules = data.schedules
  const canShowSchedulePanel =
    data.sectionAccess.schedules ||
    data.scheduleActions.create ||
    data.scheduleActions.update ||
    data.scheduleActions.delete
  const routes = getRouteDefinitions(dictionary)
    .filter((route) =>
      route.featureKey === "MARKET_NEWS_ALERT"
        ? data.sectionAccess.marketNewsRouting
        : false
    )
    .map((route) => ({
      ...route,
      setting: featureSettings.find(
        (setting) => setting.featureKey === route.featureKey
      ),
    }))
  const marketNewsRoute = routes.find(
    (route) => route.featureKey === "MARKET_NEWS_ALERT"
  )
  const marketNewsSettings = featureSettings.filter(
    (setting) => setting.featureKey === "MARKET_NEWS_ALERT"
  )
  const marketNewsRoutes: FeatureRouteView[] = marketNewsRoute
    ? marketNewsSettings.map((setting) => ({
        ...marketNewsRoute,
        setting,
        loadError: data.featureSettingsLoadError,
        readbackUnverified: !isCompleteMarketNewsSetting(setting),
      }))
    : []

  if (marketNewsRoute && hasUnidentifiedMarketNewsSetting) {
    marketNewsRoutes.push({
      ...marketNewsRoute,
      setting: undefined,
      loadError: data.featureSettingsLoadError,
      readbackUnverified: true,
    })
  } else if (marketNewsRoute && marketNewsRoutes.length === 0) {
    marketNewsRoutes.push({
      ...marketNewsRoute,
      loadError: data.featureSettingsLoadError,
    })
  }
  const visibleRoutes: FeatureRouteView[] = [
    ...(signalEngineRouteView ? [signalEngineRouteView] : []),
    ...marketNewsRoutes,
    ...(economicCalendarRouteView ? [economicCalendarRouteView] : []),
  ]
  const activeBotConnections = data.botConnections.filter(
    (connection): connection is TelegramBotConnectionResponse =>
      connection.status === "ACTIVE" && connection.id !== undefined
  )
  const activeDestinations = data.destinations.filter(
    (destination) => destination.status === "ACTIVE"
  )

  return (
    <div className={TELEGRAM_CONFIGURATION_LAYOUT_CLASS}>
      <FeatureRoutingSection
        priceScope={priceScope}
        routes={visibleRoutes}
        activeDestinations={activeDestinations}
        destinationsLoadError={data.destinationsLoadError}
        languages={data.languages}
        defaultOutputLanguageIsoCode={data.defaultOutputLanguageIsoCode}
        languageCatalogError={data.languageCatalogError}
        canUpdateEconomicCalendarRouting={
          data.manageAccess.economicCalendarRouting
        }
        canUpdateMarketNewsRouting={data.manageAccess.marketNewsRouting}
        canUpdateSignalEngineRouting={data.manageAccess.signalEngineRouting}
        canReadDestinations={data.sectionAccess.destinations}
        currentWorkspace={data.currentWorkspace}
        signalEngineWorkspace={data.signalEngineWorkspace}
        economicCalendarWorkspace={data.economicCalendarWorkspace}
        unverifiedSignalEngineUpdate={signalEngineUpdateForWorkspace}
        setUnverifiedSignalEngineUpdate={setUnverifiedSignalEngineUpdate}
      />
      {canShowSchedulePanel ? (
        <MarketAnalysisSchedulePanel
          key={
            String(templateOwner?.accountId) + "-" + data.currentWorkspace?.id
          }
          templateOwner={templateOwner}
          templateLibraryHref={templateLibraryHref}
          schedules={schedules}
          activeDestinations={activeDestinations}
          currentWorkspace={data.currentWorkspace}
          watchlistAssets={data.watchlistAssets}
          watchlistAssetsAvailable={
            data.sectionAccess.watchlistAssets && !data.watchlistAssetsLoadError
          }
          languages={data.languages}
          languageCatalogError={data.languageCatalogError}
          scheduleLoadError={data.scheduleLoadError}
          optionsLoadError={
            data.destinationsLoadError ||
            data.currentWorkspaceLoadError ||
            data.watchlistAssetsLoadError
          }
          canReadSchedules={data.sectionAccess.schedules}
          scheduleActions={data.scheduleActions}
        />
      ) : templateLibraryHref ? (
        <div className="min-[1024px]:col-span-2 min-[1024px]:row-start-2">
          <TemplateLibraryLink href={templateLibraryHref} />
        </div>
      ) : null}
      <div className="flex min-w-0 flex-col gap-8 min-[1024px]:col-start-2 min-[1024px]:row-start-1">
        <BotConnectionsCard
          botConnections={data.botConnections}
          canRead={data.sectionAccess.botConnections}
          canUpdate={data.manageAccess.botConnectionsUpdate}
          canCreate={canCreateBotConnections}
          canDelete={data.manageAccess.botConnectionsDelete}
          loadError={data.botConnectionsLoadError}
        />
        <DestinationsCard
          destinations={data.destinations}
          loadError={data.destinationsLoadError}
          activeBotConnections={activeBotConnections}
          canRead={data.sectionAccess.destinations}
          canReadBotConnections={data.sectionAccess.botConnections}
          canManage={data.manageAccess.destinations}
          botConnectionsLoadError={data.botConnectionsLoadError}
        />
      </div>
    </div>
  )
}

export function TelegramConfigurationSkeleton({
  priceAccess,
  sectionAccess,
  canCreateBotConnections = false,
  canManageDestinations = false,
}: {
  priceAccess?: boolean
  sectionAccess: TelegramConfigurationData["sectionAccess"]
  canCreateBotConnections?: boolean
  canManageDestinations?: boolean
}) {
  return (
    <div
      className={TELEGRAM_CONFIGURATION_LAYOUT_CLASS}
      aria-busy="true"
      data-testid="telegram-configuration-skeleton"
    >
      <div className="space-y-3" aria-hidden="true">
        <Skeleton className="h-6 w-36" />
        <Skeleton className="h-4 w-48" />
        {[
          sectionAccess.signalEngineRouting,
          priceAccess,
          sectionAccess.marketNewsRouting,
          sectionAccess.economicCalendarRouting,
        ].map((visible, index) =>
          visible ? <Skeleton key={index} className="h-28 w-full" /> : null
        )}
      </div>
      {sectionAccess.schedules ? (
        <Skeleton className="h-36 w-full min-[1024px]:col-span-2 min-[1024px]:row-start-2" />
      ) : null}
      <div
        className="flex min-w-0 flex-col gap-8 min-[1024px]:col-start-2 min-[1024px]:row-start-1"
        aria-hidden="true"
        data-testid="telegram-infrastructure-skeleton"
      >
        {[canCreateBotConnections, canManageDestinations].map(
          (hasAction, index) => (
            <div key={index} className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <Skeleton className="h-6 w-32" />
                {hasAction ? <Skeleton className="h-8 w-24" /> : null}
              </div>
              <Skeleton className="h-14 w-full" />
            </div>
          )
        )}
      </div>
    </div>
  )
}

function FeatureRoutingSection({
  priceScope,
  routes,
  activeDestinations,
  destinationsLoadError,
  currentWorkspace,
  signalEngineWorkspace,
  economicCalendarWorkspace,
  languages,
  defaultOutputLanguageIsoCode,
  languageCatalogError,
  canUpdateEconomicCalendarRouting,
  canUpdateMarketNewsRouting,
  canUpdateSignalEngineRouting,
  canReadDestinations,
  unverifiedSignalEngineUpdate,
  setUnverifiedSignalEngineUpdate,
}: {
  priceScope?: (PriceScope & { name: string }) | null
  routes: FeatureRouteView[]
  activeDestinations: TelegramDestinationResponse[]
  destinationsLoadError: boolean
  currentWorkspace: TelegramConfigurationData["currentWorkspace"]
  signalEngineWorkspace: TelegramConfigurationData["signalEngineWorkspace"]
  economicCalendarWorkspace: TelegramConfigurationData["economicCalendarWorkspace"]
  languages: TelegramConfigurationData["languages"]
  defaultOutputLanguageIsoCode: string | null
  languageCatalogError: boolean
  canUpdateEconomicCalendarRouting: boolean
  canUpdateMarketNewsRouting: boolean
  canUpdateSignalEngineRouting: boolean
  canReadDestinations: boolean
  unverifiedSignalEngineUpdate: UnverifiedRouteUpdate | null
  setUnverifiedSignalEngineUpdate: Dispatch<
    SetStateAction<UnverifiedRouteUpdate | null>
  >
}) {
  const { dictionary, formatMessage } = useLocalization()
  const t = dictionary.telegram
  return (
    <section className="flex flex-col gap-4" aria-labelledby="telegram-routing">
      <SectionHeader
        id="telegram-routing"
        title={t.routing.sectionTitle}
        description={
          currentWorkspace || priceScope
            ? (currentWorkspace?.name ?? priceScope?.name) +
              " · " +
              t.common.currentWorkspace
            : undefined
        }
      />
      <AppListTable className="mt-0">
        {routes.length === 0 && priceScope === undefined ? (
          <Table>
            <TableBody>
              <AccessLimitedRow colSpan={1} title={t.routing.accessLimited} />
            </TableBody>
          </Table>
        ) : (
          (priceScope === undefined
            ? routes
            : [
                ...routes.filter((r) => r.featureKey === "SIGNAL_ENGINE"),
                null,
                ...routes.filter((r) => r.featureKey !== "SIGNAL_ENGINE"),
              ]
          ).map((route, index, all) => {
            if (!route)
              return priceScope ? (
                <PriceAlertRoute
                  key={priceScope.userId + "-" + priceScope.workspaceId}
                  scope={{
                    userId: priceScope.userId,
                    workspaceId: priceScope.workspaceId,
                  }}
                  languages={languages}
                  languageCatalogError={languageCatalogError}
                />
              ) : (
                <p key="price" role="alert" className="p-4">
                  {t.routing.noWorkspaceSelected}
                </p>
              )
            const isEconomicCalendarRoute =
              route.featureKey === "ECONOMIC_CALENDAR_ALERT"
            const isMarketNewsRoute = route.featureKey === "MARKET_NEWS_ALERT"
            const isSignalEngineRoute = route.featureKey === "SIGNAL_ENGINE"
            const routeWorkspace = isEconomicCalendarRoute
              ? economicCalendarWorkspace
              : isSignalEngineRoute
                ? signalEngineWorkspace
                : currentWorkspace
            const workspaceId = routeWorkspace?.id ?? route.setting?.workspaceId
            const workspaceLabel = route.readbackUnverified
              ? (route.setting?.workspaceName ??
                (route.setting?.workspaceId !== undefined
                  ? formatMessage(t.routing.workspaceIdFallback, {
                      id: route.setting.workspaceId,
                    })
                  : t.routing.readbackWorkspaceUnknown))
              : (route.setting?.workspaceName ??
                (isEconomicCalendarRoute ? undefined : routeWorkspace?.name) ??
                (route.setting?.workspaceId !== undefined
                  ? formatMessage(t.routing.workspaceIdFallback, {
                      id: route.setting.workspaceId,
                    })
                  : t.routing.noSavedWorkspaceSettings))
            const rowId = `${route.featureKey}-${workspaceId ?? index}`
            const titleId = `telegram-route-title-${rowId}`
            const controlRoute =
              isMarketNewsRoute && !currentWorkspace && route.setting
                ? { ...route, label: `${route.label} — ${workspaceLabel}` }
                : route

            return (
              <div
                key={rowId}
                className={cn(
                  "p-4",
                  (isSignalEngineRoute || isEconomicCalendarRoute) &&
                    "@container",
                  index < all.length - 1 && "border-b border-border"
                )}
                data-feature-key={route.featureKey}
                data-testid={
                  isEconomicCalendarRoute
                    ? "economic-calendar-routing-card"
                    : isMarketNewsRoute
                      ? "market-news-routing-card"
                      : isSignalEngineRoute
                        ? "signal-engine-routing-card"
                        : undefined
                }
                aria-labelledby={titleId}
              >
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                  <div
                    className={cn(
                      "min-w-0 flex-1",
                      isSignalEngineRoute && "col-span-2 @lg:col-span-1"
                    )}
                  >
                    <h3
                      id={titleId}
                      className="flex items-center gap-2 font-medium text-foreground"
                    >
                      {isSignalEngineRoute ? (
                        <Activity
                          aria-hidden="true"
                          className="size-4 shrink-0 text-muted-foreground"
                        />
                      ) : isEconomicCalendarRoute ? (
                        <CalendarClock
                          aria-hidden="true"
                          className="size-4 shrink-0 text-muted-foreground"
                        />
                      ) : (
                        <Newspaper
                          aria-hidden="true"
                          className="size-4 shrink-0 text-muted-foreground"
                        />
                      )}
                      {route.label}
                    </h3>
                    {isMarketNewsRoute &&
                    (!currentWorkspace || route.readbackUnverified) ? (
                      <span className="mt-2 block text-xs text-muted-foreground">
                        {workspaceLabel}
                      </span>
                    ) : null}
                  </div>
                  <FeatureRouteControls
                    route={controlRoute}
                    activeDestinations={activeDestinations}
                    destinationsLoadError={destinationsLoadError}
                    currentWorkspaceId={workspaceId}
                    canReadDestinations={canReadDestinations}
                    canUpdate={
                      isSignalEngineRoute
                        ? canUpdateSignalEngineRouting
                        : isEconomicCalendarRoute
                          ? canUpdateEconomicCalendarRouting
                          : canUpdateMarketNewsRouting
                    }
                    languages={languages}
                    defaultOutputLanguageIsoCode={defaultOutputLanguageIsoCode}
                    languageCatalogError={languageCatalogError}
                    unverifiedSignalEngineUpdate={unverifiedSignalEngineUpdate}
                    setUnverifiedSignalEngineUpdate={
                      setUnverifiedSignalEngineUpdate
                    }
                  />
                </div>
              </div>
            )
          })
        )}
      </AppListTable>
    </section>
  )
}

function TemplateLibraryLink({ href }: { href: string }) {
  const { dictionary } = useLocalization()
  return (
    <LocalizedLink
      href={href}
      className={buttonVariants({ variant: "outline" })}
    >
      <Library aria-hidden="true" />
      {dictionary.telegramTemplates.entry}
    </LocalizedLink>
  )
}

function formatRunTime(
  value: string,
  locale: Parameters<typeof formatDateTime>[1],
  timeZone: string
) {
  const options = {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  } as const
  try {
    return formatDateTime(value, locale, { ...options, timeZone })
  } catch {
    return formatDateTime(value, locale, {
      ...options,
      timeZone: "UTC",
      timeZoneName: "short",
    })
  }
}

function MarketAnalysisSchedulePanel({
  templateOwner,
  templateLibraryHref,
  schedules,
  activeDestinations,
  currentWorkspace,
  watchlistAssets,
  watchlistAssetsAvailable,
  languages,
  languageCatalogError,
  scheduleLoadError,
  optionsLoadError,
  canReadSchedules,
  scheduleActions,
}: {
  schedules: TelegramMarketAnalysisScheduleResponse[]
  templateLibraryHref?: string
  templateOwner?: ScheduleOwner
  activeDestinations: TelegramDestinationResponse[]
  currentWorkspace: TelegramConfigurationData["currentWorkspace"]
  watchlistAssets: TelegramConfigurationData["watchlistAssets"]
  watchlistAssetsAvailable: boolean
  languages: TelegramConfigurationData["languages"]
  languageCatalogError: boolean
  scheduleLoadError: boolean
  optionsLoadError: boolean
  canReadSchedules: boolean
  scheduleActions: TelegramConfigurationData["scheduleActions"]
}) {
  const router = useRouter()
  const { dictionary, locale } = useLocalization()
  const t = dictionary.telegram
  const operationalSchedules = schedules.filter(
    (schedule) => schedule.status !== "REMOVED"
  )
  const hasScheduleActions = Object.values(scheduleActions).some(Boolean)
  function languageLabel(schedule: TelegramMarketAnalysisScheduleResponse) {
    if (schedule.effectiveOutputLanguageIsoCode === null)
      return dictionary.telegramScheduleTemplate.unavailable
    if (schedule.templateId) {
      const iso = schedule.effectiveOutputLanguageIsoCode
      if (
        !iso ||
        !hasPermission(
          templateOwner?.permissions ?? [],
          "telegram-template:use"
        )
      )
        return dictionary.telegramScheduleTemplate.unavailable
      return (
        languages.find(
          (item) => item.isoCode?.toLowerCase() === iso.toLowerCase()
        )?.name || iso
      )
    }
    return (
      schedule.outputLanguage?.name ??
      schedule.outputLanguage?.isoCode ??
      t.schedule.defaultLanguage
    )
  }
  const { templateAccess, initialTemplateId, onInitialTemplateConsumed } =
    useScheduleAccess(templateOwner)

  function renderSchedule(
    schedule: TelegramMarketAnalysisScheduleResponse,
    layout: "desktop" | "mobile"
  ) {
    const { lastRun: run, templateId, templateName, timezone } = schedule
    const labels = t.schedule
    const templates = dictionary.telegramScheduleTemplate
    const name =
      schedule.effectiveOutputLanguageIsoCode === null
        ? templates.unavailable
        : templateId
          ? templateName || templates.unavailable
          : templates.signapse
    const href =
      templateLibraryHref && run?.openTemplateId
        ? templateLibraryHref + "?runTemplate=" + run.openTemplateId
        : null
    const delivery = (
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1 basis-32">
          <div className="flex flex-wrap items-center gap-1 font-semibold">
            {schedule.name}
            {schedule.status === "DISABLED" && (
              <StatusBadge
                status={schedule.status}
                label={labels.inactiveStatus}
              />
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {formatScheduledAsset(schedule, dictionary)} ·{" "}
            {schedule.workspaceName}
          </p>
        </div>
        <div className="min-w-0 flex-1 basis-32">
          <div className="flex flex-wrap gap-x-1 font-medium">
            <ul
              aria-label={labels.localTimesLabel}
              className="flex flex-wrap gap-x-1 tabular-nums"
            >
              {schedule.localTimes.map((time) => (
                <li key={time}>{time}</li>
              ))}
            </ul>
            <span>{timezone}</span>
          </div>
          <p className="text-xs text-muted-foreground">
            {schedule.destination
              ? getDestinationLabel(schedule.destination, dictionary)
              : labels.noDestination}{" "}
            · {languageLabel(schedule)}
          </p>
        </div>
        <ScheduleActionButtons
          templateAccess={templateAccess}
          schedule={schedule}
          scheduleActions={scheduleActions}
          activeDestinations={activeDestinations}
          currentWorkspace={currentWorkspace}
          watchlistAssets={watchlistAssets}
          watchlistAssetsAvailable={watchlistAssetsAvailable}
          languages={languages}
          languageCatalogError={languageCatalogError}
          layout={layout}
        />
      </div>
    )
    const template = (
      <div className="grid gap-2">
        <div className="flex items-center gap-1 font-semibold">
          <FileText className="size-4 shrink-0" aria-hidden />
          {href && run?.openTemplateId === templateId ? (
            <LocalizedLink
              href={href}
              className="underline-offset-4 hover:underline"
            >
              {name}
            </LocalizedLink>
          ) : (
            name
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
          {run ? (
            <>
              <Clock aria-hidden className="size-3" />
              {labels.lastRun} ·{" "}
              <time className="tabular-nums" dateTime={run.startedAt}>
                {formatRunTime(run.startedAt, locale, timezone)}
              </time>
              <Badge
                variant={
                  run.outcome === "SENT"
                    ? "success"
                    : run.outcome === "FAILED"
                      ? "destructive"
                      : "warning"
                }
              >
                {labels[run.outcome]}
              </Badge>
            </>
          ) : (
            labels.noRuns
          )}
        </div>
      </div>
    )
    const details = (
      <div className="text-sm text-muted-foreground">
        {run?.outcome === "SENT" ? labels.textDelivered : run?.reason}
        {href && run?.openTemplateId !== templateId && (
          <LocalizedLink
            href={href}
            className="block font-medium text-foreground underline underline-offset-4"
          >
            {labels.openRunTemplate}
          </LocalizedLink>
        )}
      </div>
    )
    if (layout === "mobile")
      return (
        <article
          key={schedule.id}
          className="grid min-w-0 gap-3 border-b p-4 text-sm [overflow-wrap:anywhere] last:border-b-0"
        >
          {delivery}
          {template}
          {run && details}
        </article>
      )
    return (
      <TableRow
        key={schedule.id}
        className="border-border hover:bg-muted/50 [&>td]:py-4 [&>td]:[overflow-wrap:anywhere] [&>td]:whitespace-normal"
      >
        <TableCell>{delivery}</TableCell>
        <TableCell>{template}</TableCell>
        <TableCell>{details}</TableCell>
      </TableRow>
    )
  }

  const renderDesktopState = () => {
    if (!canReadSchedules) {
      return <AccessLimitedRow colSpan={3} title={t.schedule.accessLimited} />
    }

    if (scheduleLoadError) {
      return (
        <AppListTableEmptyState colSpan={3}>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CalendarClock />
            </EmptyMedia>
            <EmptyTitle role="alert">{t.schedule.loadError}</EmptyTitle>
            <EmptyDescription>
              {t.schedule.loadErrorDescription}
            </EmptyDescription>
            <Button
              type="button"
              variant="outline"
              onClick={() => router.refresh()}
            >
              {t.schedule.retry}
            </Button>
          </EmptyHeader>
        </AppListTableEmptyState>
      )
    }

    if (operationalSchedules.length === 0) {
      return (
        <AppListTableEmptyState colSpan={3}>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CalendarClock />
            </EmptyMedia>
            <EmptyTitle>{t.schedule.emptyTitle}</EmptyTitle>
            <EmptyDescription>{t.schedule.emptyDescription}</EmptyDescription>
          </EmptyHeader>
        </AppListTableEmptyState>
      )
    }

    return operationalSchedules.map((schedule) =>
      renderSchedule(schedule, "desktop")
    )
  }

  const renderMobileState = () => {
    if (!canReadSchedules) {
      return (
        <p role="status" className="p-4 text-sm text-muted-foreground">
          {t.schedule.accessLimited}
        </p>
      )
    }

    if (scheduleLoadError) {
      return (
        <div className="flex flex-col items-start gap-3 p-4">
          <div>
            <p role="alert" className="font-medium">
              {t.schedule.loadError}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {t.schedule.loadErrorDescription}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => router.refresh()}
          >
            {t.schedule.retry}
          </Button>
        </div>
      )
    }

    if (operationalSchedules.length === 0) {
      return (
        <div className="p-4">
          <p className="font-medium">{t.schedule.emptyTitle}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {t.schedule.emptyDescription}
          </p>
        </div>
      )
    }

    return operationalSchedules.map((schedule) =>
      renderSchedule(schedule, "mobile")
    )
  }

  return (
    <section
      className="flex min-w-0 flex-col gap-4 min-[1024px]:col-span-2 min-[1024px]:row-start-2"
      aria-labelledby="telegram-schedule-heading"
    >
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <h2
            id="telegram-schedule-heading"
            tabIndex={-1}
            className="text-lg font-semibold text-foreground"
          >
            {t.schedule.panelTitle}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 md:ms-auto md:justify-end">
          {templateLibraryHref && (
            <TemplateLibraryLink href={templateLibraryHref} />
          )}
          {scheduleActions.create ? (
            <CreateTelegramScheduleDialog
              templateAccess={templateAccess}
              initialTemplateId={initialTemplateId}
              onInitialTemplateConsumed={onInitialTemplateConsumed}
              activeDestinations={activeDestinations}
              currentWorkspace={currentWorkspace}
              watchlistAssets={watchlistAssets}
              languages={languages}
              languageCatalogError={languageCatalogError}
              canCreate={scheduleActions.create}
            />
          ) : !hasScheduleActions ? (
            <span className="text-sm text-muted-foreground">
              {t.schedule.readOnlyDescription}
            </span>
          ) : null}
        </div>
      </div>
      {optionsLoadError ? (
        <SectionReadError message={t.schedule.optionsLoadError} />
      ) : null}
      <AppListTable className="mt-0 md:hidden">
        {renderMobileState()}
      </AppListTable>
      <AppListTable className="mt-0 hidden md:block">
        <Table className="w-full table-fixed">
          <TableHeader>
            <AppListTableHeaderRow>
              <AppListTableHead className="w-[38%]">
                {t.schedule.scheduleDelivery}
              </AppListTableHead>
              <AppListTableHead className="w-[30%]">
                {t.schedule.templateRun}
              </AppListTableHead>
              <AppListTableHead>{t.schedule.publishing}</AppListTableHead>
            </AppListTableHeaderRow>
          </TableHeader>
          <TableBody>{renderDesktopState()}</TableBody>
        </Table>
      </AppListTable>
    </section>
  )
}

function ScheduleActionButtons({
  templateAccess,
  schedule,
  scheduleActions,
  activeDestinations,
  currentWorkspace,
  watchlistAssets,
  watchlistAssetsAvailable,
  languages,
  languageCatalogError,
  layout,
}: {
  schedule: TelegramMarketAnalysisScheduleResponse
  scheduleActions: TelegramConfigurationData["scheduleActions"]
  activeDestinations: TelegramDestinationResponse[]
  currentWorkspace: TelegramConfigurationData["currentWorkspace"]
  watchlistAssets: TelegramConfigurationData["watchlistAssets"]
  watchlistAssetsAvailable: boolean
  languages: TelegramConfigurationData["languages"]
  languageCatalogError: boolean
  layout: "mobile" | "desktop"
  templateAccess?: ReturnType<typeof useScheduleAccess>["templateAccess"]
}) {
  const { dictionary } = useLocalization()
  const t = dictionary.telegram
  const deleteTriggerId =
    "telegram-schedule-delete-" + schedule.id + "-" + layout
  const otherDeleteTriggerId = `telegram-schedule-delete-${schedule.id}-${layout === "mobile" ? "desktop" : "mobile"}`

  return (
    <div
      className={
        layout === "mobile"
          ? "flex shrink-0 items-start gap-2"
          : "flex flex-wrap justify-end gap-1"
      }
    >
      {scheduleActions.update &&
      schedule.canEdit &&
      schedule.status === "ACTIVE" ? (
        <UpdateTelegramScheduleDialog
          templateAccess={templateAccess}
          schedule={schedule}
          activeDestinations={activeDestinations}
          watchlistAssets={watchlistAssets}
          languages={languages}
          languageCatalogError={languageCatalogError}
          assetEditable={
            watchlistAssetsAvailable &&
            currentWorkspace?.id === schedule.workspaceId
          }
          assetPreservedReason={
            !watchlistAssetsAvailable
              ? "watchlistUnavailable"
              : currentWorkspace
                ? "otherWorkspace"
                : "workspaceUnavailable"
          }
          canUpdate={scheduleActions.update}
        />
      ) : null}
      {scheduleActions.delete ? (
        <ActionConfirmDialog
          title={t.schedule.deleteTitle}
          description={t.schedule.deleteDescription}
          actionLabel={t.schedule.deleteAction}
          triggerLabel={t.schedule.deleteTrigger}
          triggerTooltip={t.schedule.deleteTrigger}
          restoreFocusId={deleteTriggerId}
          restoreFocusCandidates={[otherDeleteTriggerId]}
          successFocusId="telegram-schedule-heading"
          trigger={
            <Button
              id={deleteTriggerId}
              type="button"
              variant="destructive"
              size="icon-sm"
              aria-label={t.schedule.deleteTrigger}
              aria-describedby={`${deleteTriggerId}-tooltip`}
              title={t.schedule.deleteTrigger}
            >
              <Trash2 data-icon="inline-start" />
            </Button>
          }
          action={() => deleteTelegramMarketAnalysisSchedule(schedule.id)}
          successMessage={t.schedule.deleteSuccess}
        />
      ) : null}
    </div>
  )
}

function FeatureRouteControls({
  route,
  activeDestinations,
  destinationsLoadError,
  currentWorkspaceId,
  canReadDestinations,
  canUpdate,
  languages,
  defaultOutputLanguageIsoCode,
  languageCatalogError,
  unverifiedSignalEngineUpdate,
  setUnverifiedSignalEngineUpdate,
}: {
  route: FeatureRouteView
  activeDestinations: TelegramDestinationResponse[]
  destinationsLoadError: boolean
  currentWorkspaceId?: number
  canReadDestinations: boolean
  canUpdate: boolean
  languages: LanguageResponse[]
  defaultOutputLanguageIsoCode: string | null
  languageCatalogError: boolean
  unverifiedSignalEngineUpdate: UnverifiedRouteUpdate | null
  setUnverifiedSignalEngineUpdate: Dispatch<
    SetStateAction<UnverifiedRouteUpdate | null>
  >
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const destinationFocusTarget = useRef<HTMLButtonElement | HTMLElement | null>(
    null
  )
  const languageFocusTarget = useRef<HTMLButtonElement | null>(null)
  const timezoneFocusTarget = useRef<HTMLInputElement | null>(null)
  const switchFocusTarget = useRef<HTMLButtonElement | null>(null)
  const previewFocusTarget = useRef<HTMLButtonElement | null>(null)
  const restoreFocusAfterClear = useRef(false)
  const restoreFocusAfterReadback = useRef(false)
  const focusReadbackStatusAfterUpdate = useRef(false)
  const readbackStatusTarget = useRef<HTMLDivElement | null>(null)
  const [localUnverifiedUpdate, setLocalUnverifiedUpdate] =
    useState<UnverifiedRouteUpdate | null>(null)
  const [confirmedTimezone, setConfirmedTimezone] = useState<{
    setting: typeof route.setting
    workspaceId: typeof currentWorkspaceId
    value: string
  } | null>(null)
  const timezoneValue =
    confirmedTimezone &&
    confirmedTimezone.workspaceId === currentWorkspaceId &&
    confirmedTimezone.setting === route.setting
      ? confirmedTimezone.value
      : (route.setting?.timezone ?? "UTC")
  const [timezoneQueryState, setTimezoneQueryState] = useState<{
    timezone: string
    query: string | null
  }>({ timezone: timezoneValue, query: null })
  const timezoneQuery =
    timezoneQueryState.timezone === timezoneValue
      ? timezoneQueryState.query
      : null
  const [timezoneUpdateError, setTimezoneUpdateError] = useState<string | null>(
    null
  )
  const isSignalEngineRoute = route.featureKey === "SIGNAL_ENGINE"
  const unverifiedUpdate = isSignalEngineRoute
    ? unverifiedSignalEngineUpdate
    : localUnverifiedUpdate
  const setUnverifiedUpdate = isSignalEngineRoute
    ? setUnverifiedSignalEngineUpdate
    : setLocalUnverifiedUpdate
  const updateReadbackUnverified = isUpdateReadbackUnverified(
    route,
    currentWorkspaceId,
    unverifiedUpdate
  )
  if (!isSignalEngineRoute && unverifiedUpdate && !updateReadbackUnverified) {
    setLocalUnverifiedUpdate(null)
  }
  const controlId = useId()
  const { dictionary, formatMessage } = useLocalization()
  const t = dictionary.telegram
  const isMarketNewsRoute = route.featureKey === "MARKET_NEWS_ALERT"
  const isEconomicCalendarRoute = route.featureKey === "ECONOMIC_CALENDAR_ALERT"
  const timezoneGroups = useMemo(
    () =>
      isEconomicCalendarRoute
        ? getTimezoneGroups(dictionary, timezoneValue)
        : [],
    [dictionary, isEconomicCalendarRoute, timezoneValue]
  )
  const selectedTimezone =
    timezoneGroups
      .flatMap((group) => group.items)
      .find((item) => item.value === timezoneValue) ?? null
  const previewConfigurationUnverified =
    route.loadError || route.readbackUnverified || updateReadbackUnverified
  const previewLanguageIsoCode = previewConfigurationUnverified
    ? undefined
    : (route.setting?.outputLanguage?.isoCode ??
      defaultOutputLanguageIsoCode ??
      undefined)
  const previewControl = isSignalEngineRoute ? (
    <TelegramSignalEnginePreview
      triggerRef={previewFocusTarget}
      languageIsoCode={previewLanguageIsoCode}
      languageLabel={
        (!previewConfigurationUnverified &&
          route.setting?.outputLanguage?.name) ||
        languages.find(
          (language) => language.isoCode === previewLanguageIsoCode
        )?.name ||
        previewLanguageIsoCode ||
        t.signalEnginePreview.languageUnverified
      }
      destinationLabel={
        previewConfigurationUnverified
          ? t.signalEnginePreview.configurationUnverified
          : route.setting?.destination
            ? getDestinationLabel(route.setting.destination, dictionary)
            : t.routing.noDestination
      }
    />
  ) : null
  const isPersistedRoute =
    isMarketNewsRoute || isEconomicCalendarRoute || isSignalEngineRoute
  const persistedDestinationId = route.setting?.destination?.id.toString() ?? ""
  const persistedLanguageIsoCode = route.setting?.outputLanguage?.isoCode ?? ""
  const [destinationId, setDestinationId] = useState(persistedDestinationId)
  const [outputLanguageIsoCode, setOutputLanguageIsoCode] = useState(
    persistedLanguageIsoCode
  )

  useEffect(() => {
    if (!focusReadbackStatusAfterUpdate.current) return

    focusReadbackStatusAfterUpdate.current = false
    readbackStatusTarget.current?.focus()
  }, [updateReadbackUnverified])

  useEffect(() => {
    if (updateReadbackUnverified || !restoreFocusAfterReadback.current) return
    restoreFocusAfterReadback.current = false
    for (const target of [
      switchFocusTarget.current,
      destinationFocusTarget.current,
      languageFocusTarget.current,
      timezoneFocusTarget.current,
      previewFocusTarget.current,
    ]) {
      if (
        target?.isConnected &&
        !(target instanceof HTMLButtonElement && target.disabled)
      ) {
        target.focus()
        if (document.activeElement === target) break
      }
    }
  }, [updateReadbackUnverified])

  useEffect(() => {
    if (!restoreFocusAfterClear.current) return

    restoreFocusAfterClear.current = false

    for (const focusTarget of [
      destinationFocusTarget.current,
      languageFocusTarget.current,
      switchFocusTarget.current,
    ]) {
      if (!focusTarget?.isConnected || focusTarget.matches(":disabled")) {
        continue
      }

      focusTarget.focus()
      if (document.activeElement === focusTarget) break
    }
  }, [persistedDestinationId, persistedLanguageIsoCode, route.setting?.enabled])

  function setDestinationFocusTarget(element: HTMLElement | null) {
    destinationFocusTarget.current = element
  }

  function retryReadback() {
    if (!unverifiedUpdate?.outcomeUnknown || !isSignalEngineRoute) {
      router.refresh()
      return
    }

    startTransition(async () => {
      try {
        const settings = await getTelegramFeatureSettings({
          featureKey: "SIGNAL_ENGINE",
          workspaceId: unverifiedUpdate.workspaceId,
        })
        if (
          settings.length > 1 ||
          (settings[0] &&
            !isCompleteSignalEngineSetting(
              settings[0],
              unverifiedUpdate.workspaceId
            ))
        ) {
          throw new Error("Invalid Signal Engine readback")
        }
        restoreFocusAfterReadback.current = true
        setUnverifiedUpdate((current) =>
          current === unverifiedUpdate
            ? { ...current, observedReadback: settings[0] ?? null }
            : current
        )
        router.refresh()
      } catch {
        toast.error(t.routing.settingsLoadError)
      }
    })
  }

  if (isPersistedRoute && route.loadError) {
    return (
      <>
        {previewControl ? (
          <div className="col-span-2 justify-self-end @lg:col-span-1 @lg:col-start-2 @lg:row-start-1">
            {previewControl}
          </div>
        ) : null}
        <div
          className="col-span-2 flex min-w-0 flex-col gap-2 text-sm"
          role="alert"
        >
          <span className="text-destructive">
            {t.routing.settingsLoadError}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-fit"
            onClick={retryReadback}
            disabled={isPending}
          >
            {t.routing.retry}
          </Button>
        </div>
      </>
    )
  }

  if (
    isPersistedRoute &&
    (route.readbackUnverified || updateReadbackUnverified)
  ) {
    return (
      <>
        {previewControl ? (
          <div className="col-span-2 justify-self-end @lg:col-span-1 @lg:col-start-2 @lg:row-start-1">
            {previewControl}
          </div>
        ) : null}
        <div className="col-span-2 flex min-w-0 flex-col items-start gap-2">
          <div
            ref={readbackStatusTarget}
            className="min-w-0 text-sm text-muted-foreground"
            role="status"
            aria-busy={isPending}
            tabIndex={-1}
          >
            {isPending
              ? dictionary.common.loading
              : isSignalEngineRoute && unverifiedUpdate?.outcomeUnknown
                ? t.routing.signalEngineUpdateUnknown
                : isEconomicCalendarRoute
                  ? t.routing.economicCalendarReadbackUnverified
                  : isSignalEngineRoute
                    ? t.routing.signalEngineReadbackUnverified
                    : t.routing.readbackUnverified}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-fit"
            onClick={retryReadback}
            disabled={isPending}
          >
            {t.routing.retry}
          </Button>
        </div>
      </>
    )
  }
  const routeSupportsLanguage = route.featureKey !== "SCHEDULED_MARKET_ANALYSIS"
  const savedDestination = route.setting?.destination ?? null
  const savedDestinationLabel = savedDestination
    ? `${getDestinationLabel(savedDestination, dictionary)}${
        (isEconomicCalendarRoute && savedDestination.status !== "ACTIVE") ||
        (isSignalEngineRoute &&
          (savedDestination.status !== "ACTIVE" ||
            (canReadDestinations &&
              !destinationsLoadError &&
              !activeDestinations.some(
                (destination) => destination.id === savedDestination.id
              ))))
          ? ` — ${t.routing.unavailableDestination}`
          : ""
      }`
    : null
  const selectedDestinationId = isPersistedRoute
    ? persistedDestinationId
    : destinationId
  const hasSelectedActiveDestination = Boolean(
    selectedDestinationId &&
    (canReadDestinations && !(isSignalEngineRoute && destinationsLoadError)
      ? activeDestinations.some(
          (destination) => destination.id.toString() === selectedDestinationId
        )
      : savedDestination?.status === "ACTIVE") &&
    (!isPersistedRoute || savedDestination?.status === "ACTIVE")
  )
  const canUpdateRoute = canUpdate && Boolean(currentWorkspaceId)
  const destinationControlDisabled =
    !canUpdateRoute ||
    !canReadDestinations ||
    activeDestinations.length === 0 ||
    isPending
  const mayDisableUnavailableRoute =
    (isMarketNewsRoute || isSignalEngineRoute) &&
    Boolean(route.setting?.enabled)
  const switchDisabled =
    !canUpdateRoute ||
    isPending ||
    (!isEconomicCalendarRoute &&
      !hasSelectedActiveDestination &&
      !mayDisableUnavailableRoute)
  const languageControlDisabled =
    !canUpdateRoute ||
    (!isPersistedRoute && !hasSelectedActiveDestination) ||
    isPending ||
    languageCatalogError
  const shouldExplainMissingDestination =
    isPersistedRoute &&
    canUpdateRoute &&
    !route.setting?.enabled &&
    !hasSelectedActiveDestination
  const missingDestinationDescription = canReadDestinations
    ? t.routing.enableDestinationRequired
    : t.routing.destinationReadRequired
  const showEnableHint =
    canUpdateRoute &&
    route.setting?.enabled === false &&
    savedDestination?.status === "ACTIVE" &&
    savedDestination.id.toString() === selectedDestinationId &&
    hasSelectedActiveDestination
  const switchDescription =
    (isEconomicCalendarRoute || isSignalEngineRoute) && !canUpdate
      ? t.routing.routeReadOnlyDescription
      : isMarketNewsRoute && route.setting && !canUpdate
        ? t.routing.routeReadOnlyDescription
        : shouldExplainMissingDestination
          ? missingDestinationDescription
          : showEnableHint
            ? t.routing.enableSavedDestination
            : null
  const destinationItems = [
    ...(isPersistedRoute && savedDestination
      ? [
          {
            value: persistedDestinationId,
            label:
              savedDestinationLabel ??
              getDestinationLabel(savedDestination, dictionary),
            disabled:
              savedDestination.status !== "ACTIVE" ||
              !canReadDestinations ||
              !activeDestinations.some(
                (destination) => destination.id === savedDestination.id
              ),
          },
        ]
      : []),
    ...activeDestinations
      .filter(
        (destination) =>
          !isPersistedRoute ||
          destination.id.toString() !== persistedDestinationId
      )
      .map((destination) => ({
        value: destination.id.toString(),
        label: getDestinationLabel(destination, dictionary),
        disabled: false,
      })),
  ]

  function updateRoute(
    overrides: {
      destinationId?: number | null
      enabled?: boolean
      outputLanguageIsoCode?: string | null
      timezone?: string
    },
    successMessage: string
  ) {
    if (!currentWorkspaceId) return
    if (!isPersistedRoute && !destinationId && overrides.destinationId == null)
      return

    const requestInput = isPersistedRoute
      ? {
          featureKey: route.featureKey,
          workspaceId: currentWorkspaceId,
          ...(!route.setting &&
          !(isEconomicCalendarRoute && overrides.timezone !== undefined)
            ? { enabled: false }
            : {}),
          ...overrides,
        }
      : {
          featureKey: route.featureKey,
          workspaceId: currentWorkspaceId,
          destinationId: Number(
            typeof overrides.destinationId === "number"
              ? overrides.destinationId
              : destinationId
          ),
          enabled: route.setting?.enabled ?? false,
          outputLanguageIsoCode: outputLanguageIsoCode || undefined,
          ...overrides,
        }
    const request =
      getUpdateTelegramFeatureSettingSchema(dictionary).safeParse(requestInput)

    if (!request.success) {
      if (overrides.timezone !== undefined) {
        setTimezoneUpdateError(t.timezoneInvalid)
      }
      toast.error(t.routing.updateError)
      return
    }
    const parsedRequest = request.data

    startTransition(async () => {
      function markUnverified(outcomeUnknown: boolean) {
        const remainsUnknown =
          outcomeUnknown || Boolean(unverifiedUpdate?.outcomeUnknown)
        focusReadbackStatusAfterUpdate.current = true
        setUnverifiedUpdate({
          featureKey: parsedRequest.featureKey,
          workspaceId: parsedRequest.workspaceId,
          routeAtUpdate: route,
          outcomeUnknown: remainsUnknown,
        })
        if (!remainsUnknown) router.refresh()
      }

      let result
      try {
        result = await updateTelegramFeatureSetting(parsedRequest)
      } catch {
        if (isSignalEngineRoute) markUnverified(true)
        else {
          if (overrides.timezone !== undefined) {
            setTimezoneUpdateError(t.routing.updateError)
          }
          toast.error(t.routing.updateError)
        }
        return
      }

      if (result.success) {
        if (overrides.timezone !== undefined) {
          setTimezoneUpdateError(null)
        }
        if ("readbackUnverified" in result.data) {
          markUnverified(result.data.outcomeUnknown === true)
          return
        }

        const savedSetting = result.data
        setUnverifiedUpdate((current) =>
          isSignalEngineRoute && current?.outcomeUnknown
            ? { ...current, observedReadback: savedSetting }
            : null
        )
        if (isPersistedRoute && overrides.destinationId === null) {
          restoreFocusAfterClear.current = true
          if (
            destinationFocusTarget.current &&
            !destinationFocusTarget.current.matches(":disabled")
          ) {
            destinationFocusTarget.current.focus()
          }
        }
        toast.success(successMessage)
        if (overrides.timezone !== undefined) {
          setConfirmedTimezone({
            setting: route.setting,
            workspaceId: currentWorkspaceId,
            value: savedSetting.timezone,
          })
        } else {
          router.refresh()
        }
      } else {
        if (overrides.timezone !== undefined) {
          setTimezoneUpdateError(result.error)
        }
        toast.error(result.error)
      }
    })
  }

  function handleDestinationChange(value: string | null) {
    if (value === null) return

    if (!isPersistedRoute) setDestinationId(value)
    updateRoute(
      { destinationId: Number(value) },
      t.routing.destinationUpdateSuccess
    )
  }

  function handleLanguageChange(value: string | null) {
    if (value === null || !routeSupportsLanguage) return

    const nextLanguage = value === DEFAULT_FEATURE_LANGUAGE_VALUE ? "" : value
    if (!isPersistedRoute) setOutputLanguageIsoCode(nextLanguage)
    updateRoute(
      {
        outputLanguageIsoCode: isPersistedRoute
          ? nextLanguage || null
          : nextLanguage || undefined,
      },
      nextLanguage
        ? t.routing.languageUpdateSuccess
        : t.routing.languageClearSuccess
    )
  }

  function handleTimezoneChange(value: string | null) {
    if (!value || !isEconomicCalendarRoute) return

    setTimezoneUpdateError(null)
    updateRoute({ timezone: value }, t.routing.timezoneUpdateSuccess)
  }

  function handleCheckedChange(enabled: boolean) {
    if (enabled && !hasSelectedActiveDestination && !isEconomicCalendarRoute) {
      toast.error(t.routing.enableDestinationRequired)
      return
    }

    updateRoute(
      { enabled },
      enabled ? t.routing.enabledSuccess : t.routing.disabledSuccess
    )
  }

  const languageOptions = languages.filter(isSelectableLanguage)
  const currentOutputLanguage = route.setting?.outputLanguage
  const hasCurrentLanguageInCatalog = currentOutputLanguage?.isoCode
    ? languages.some(
        (language) => language.isoCode === currentOutputLanguage.isoCode
      )
    : true

  if (
    currentOutputLanguage &&
    isSelectableLanguage(currentOutputLanguage) &&
    !hasCurrentLanguageInCatalog
  ) {
    languageOptions.unshift(currentOutputLanguage)
  }

  const languageItems = [
    {
      value: DEFAULT_FEATURE_LANGUAGE_VALUE,
      label: t.routing.defaultLanguage,
    },
    ...languageOptions.map((language) => ({
      value: language.isoCode,
      label: `${language.name || language.isoCode} (${language.isoCode})${
        !hasCurrentLanguageInCatalog &&
        language.isoCode === currentOutputLanguage?.isoCode
          ? ` — ${t.routing.languageUnavailable}`
          : ""
      }`,
    })),
  ]

  const languageDescriptionId = `telegram-route-language-description-${controlId}`
  const languageDescription = languageCatalogError
    ? t.routing.languageCatalogError
    : !isPersistedRoute && !hasSelectedActiveDestination
      ? t.routing.languageDestinationRequired
      : null
  const timezoneInputId = `telegram-route-timezone-${controlId}`
  const timezoneDescriptionId = `${timezoneInputId}-description`
  const timezoneErrorId = `${timezoneInputId}-error`
  const timezoneDescribedBy = timezoneUpdateError
    ? `${timezoneDescriptionId} ${timezoneErrorId}`
    : timezoneDescriptionId
  const timezoneControl = isEconomicCalendarRoute ? (
    <Field
      className="min-w-0 gap-1"
      data-invalid={Boolean(timezoneUpdateError)}
      data-disabled={!canUpdateRoute || isPending}
    >
      <FieldLabel
        htmlFor={timezoneInputId}
        className="text-xs font-medium text-muted-foreground"
      >
        {t.routing.timezoneColumn}
      </FieldLabel>
      <Combobox
        items={timezoneGroups}
        value={selectedTimezone}
        inputValue={timezoneQuery ?? selectedTimezone?.label ?? ""}
        onInputValueChange={(query, details) => {
          if (details.reason === "input-change") {
            setTimezoneQueryState({ timezone: timezoneValue, query })
          }
        }}
        onOpenChange={(open) => {
          if (!open)
            setTimezoneQueryState({ timezone: timezoneValue, query: null })
        }}
        onValueChange={(item) => handleTimezoneChange(item?.value ?? null)}
        disabled={!canUpdateRoute || isPending}
      >
        <ComboboxInput
          ref={timezoneFocusTarget}
          id={timezoneInputId}
          placeholder={t.routing.timezonePlaceholder}
          disabled={!canUpdateRoute || isPending}
          aria-label={formatMessage(t.routing.timezoneAria, {
            route: route.label,
          })}
          aria-busy={isPending}
          aria-invalid={Boolean(timezoneUpdateError)}
          aria-describedby={timezoneDescribedBy}
        >
          <InputGroupAddon>
            <GlobeIcon />
          </InputGroupAddon>
        </ComboboxInput>
        <ComboboxContent alignOffset={-28} className="w-60">
          <ComboboxEmpty>{t.routing.timezoneEmpty}</ComboboxEmpty>
          <ComboboxList>
            {(group) => (
              <ComboboxGroup key={group.value} items={group.items}>
                <ComboboxLabel>{group.label}</ComboboxLabel>
                <ComboboxCollection>
                  {(item) => (
                    <ComboboxItem key={item.value} value={item}>
                      {item.label}
                    </ComboboxItem>
                  )}
                </ComboboxCollection>
              </ComboboxGroup>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      <FieldDescription id={timezoneDescriptionId} className="sr-only">
        {formatMessage(t.routing.timezoneDescription, { route: route.label })}
      </FieldDescription>
      <FieldError id={timezoneErrorId}>{timezoneUpdateError}</FieldError>
    </Field>
  ) : null
  const switchDescriptionId = `telegram-route-switch-description-${controlId}`
  const clearDestinationLabel = formatMessage(t.routing.destinationClearAria, {
    route: route.label,
  })
  function clearDestination() {
    updateRoute(
      { destinationId: null, enabled: false },
      t.routing.destinationClearSuccess
    )
  }
  const selectedDestination =
    destinationItems.find((item) => item.value === selectedDestinationId) ??
    null
  const canChooseDestination =
    canReadDestinations && activeDestinations.length > 0
  const clearDestinationButton =
    (isMarketNewsRoute || isEconomicCalendarRoute || isSignalEngineRoute) &&
    savedDestination ? (
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={clearDestinationLabel}
        disabled={!canUpdateRoute || isPending}
        onClick={clearDestination}
      >
        <X aria-hidden="true" />
      </Button>
    ) : null
  const destinationControl =
    (isEconomicCalendarRoute || isSignalEngineRoute) && !canReadDestinations ? (
      <div className="flex min-w-0 items-center justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="truncate text-sm text-muted-foreground">
            {savedDestination ? savedDestinationLabel : t.routing.noDestination}
          </span>
          <span className="text-xs text-muted-foreground" role="status">
            {t.routing.destinationReadOnly}
          </span>
        </div>
        {clearDestinationButton}
      </div>
    ) : (isEconomicCalendarRoute || isSignalEngineRoute) &&
      destinationsLoadError ? (
      <div className="flex min-w-0 items-center justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="truncate text-sm text-muted-foreground">
            {savedDestination ? savedDestinationLabel : t.routing.noDestination}
          </span>
          <span role="alert" className="text-xs text-destructive">
            {t.destination.loadError}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-fit"
            onClick={() => router.refresh()}
          >
            {t.routing.retry}
          </Button>
        </div>
        {clearDestinationButton}
      </div>
    ) : !savedDestination && activeDestinations.length === 0 ? (
      <span
        ref={setDestinationFocusTarget}
        className="text-sm text-muted-foreground"
        role="status"
        tabIndex={-1}
      >
        {isSignalEngineRoute
          ? t.routing.noEligibleSignalDestination
          : t.destination.noActiveDestination}
      </span>
    ) : (
      <div className="flex min-w-0 items-center gap-2">
        <RouteDestination
          items={destinationItems}
          value={selectedDestination}
          inputRef={setDestinationFocusTarget}
          label={formatMessage(t.routing.destinationSelectorAria, {
            route: route.label,
          })}
          clearLabel={clearDestinationLabel}
          showClear={
            isPersistedRoute &&
            Boolean(savedDestination) &&
            canChooseDestination
          }
          pending={isPending}
          disabled={destinationControlDisabled}
          onClear={clearDestination}
          onChange={handleDestinationChange}
        />
        {!canChooseDestination && clearDestinationButton}
      </div>
    )
  const languageControl = routeSupportsLanguage ? (
    <div className="flex min-w-0 flex-col gap-1">
      <Select
        items={languageItems}
        value={
          (isPersistedRoute
            ? persistedLanguageIsoCode
            : outputLanguageIsoCode) || DEFAULT_FEATURE_LANGUAGE_VALUE
        }
        onValueChange={handleLanguageChange}
        disabled={languageControlDisabled}
      >
        <SelectTrigger
          ref={languageFocusTarget}
          className="w-full"
          aria-busy={isPending}
          aria-label={formatMessage(t.routing.languageAria, {
            route: route.label,
          })}
          aria-describedby={
            languageDescription ? languageDescriptionId : undefined
          }
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectItem value={DEFAULT_FEATURE_LANGUAGE_VALUE}>
              {t.routing.defaultLanguage}
            </SelectItem>
            {languageOptions.map((language) => (
              <SelectItem key={language.isoCode} value={language.isoCode}>
                {language.name || language.isoCode} ({language.isoCode})
                {!hasCurrentLanguageInCatalog &&
                language.isoCode === currentOutputLanguage?.isoCode
                  ? ` — ${t.routing.languageUnavailable}`
                  : ""}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      {languageDescription ? (
        <span
          id={languageDescriptionId}
          className="text-xs text-muted-foreground"
          role="status"
        >
          {languageDescription}
        </span>
      ) : null}
    </div>
  ) : (
    <span className="text-sm text-muted-foreground">
      {t.routing.languageNotApplicable}
    </span>
  )
  const switchControl = (
    <div className="flex flex-col items-center gap-1">
      <AppSwitchBadge
        className="ms-auto"
        active={Boolean(route.setting?.enabled)}
        disabled={switchDisabled}
        label={route.setting?.enabled ? t.common.enabled : t.common.paused}
      >
        <Switch
          ref={switchFocusTarget}
          checked={Boolean(route.setting?.enabled)}
          disabled={switchDisabled}
          onCheckedChange={handleCheckedChange}
          aria-label={formatMessage(t.routing.switchAria, {
            route: route.label,
          })}
          aria-describedby={switchDescription ? switchDescriptionId : undefined}
          aria-busy={isPending}
        />
      </AppSwitchBadge>
      {switchDescription ? (
        <span
          id={switchDescriptionId}
          className="max-w-32 text-center text-xs text-muted-foreground"
          role="status"
        >
          {switchDescription}
        </span>
      ) : null}
      {isPending ? (
        <span className="sr-only" role="status">
          {t.routing.saving}
        </span>
      ) : null}
    </div>
  )

  return (
    <div className="contents">
      <div
        className={cn(
          "justify-self-end",
          isSignalEngineRoute ? previewActions : "col-start-2 row-start-1"
        )}
      >
        {previewControl}
        {switchControl}
      </div>
      <div
        className={cn(
          "col-span-2 grid gap-3",
          isSignalEngineRoute
            ? previewFields
            : isEconomicCalendarRoute
              ? "md:grid-cols-[minmax(0,1fr)_12rem] @2xl:grid-cols-[minmax(0,1fr)_12rem_minmax(0,14rem)]"
              : "md:grid-cols-[minmax(0,1fr)_12rem]"
        )}
      >
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-xs font-medium text-muted-foreground">
            {t.routing.destinationColumn}
          </span>
          {destinationControl}
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-xs font-medium text-muted-foreground">
            {t.routing.languageColumn}
          </span>
          {languageControl}
        </div>
        {timezoneControl}
      </div>
      {isSignalEngineRoute && unverifiedUpdate?.outcomeUnknown ? (
        <div className="col-span-2 flex min-w-0 flex-col items-start gap-2">
          <div className="text-sm text-muted-foreground" role="status">
            {t.routing.signalEngineReadbackSnapshot}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={retryReadback}
            disabled={isPending}
          >
            {t.routing.retry}
          </Button>
        </div>
      ) : null}
    </div>
  )
}

function formatScheduledAsset(
  schedule: TelegramMarketAnalysisScheduleResponse,
  dictionary: Dictionary
) {
  const asset = schedule.asset

  if (!asset) return dictionary.telegram.schedule.noAsset

  return (
    [asset.assetSymbol, asset.assetName].filter(Boolean).join(" — ") ||
    String(asset.assetId)
  )
}
