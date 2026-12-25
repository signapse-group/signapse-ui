"use client"
import { useEffect, useMemo, useState } from "react"
import { Bell } from "lucide-react"
import { useLocalization } from "@/app/lib/i18n/provider"
import { DEV_AUTH_PERMISSION } from "@/app/lib/permissions"
import { AppSidebar } from "@/components/app-sidebar"
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar"
import { AssetCategoryBadge } from "@/components/asset-category-badge"
import { AppHeader } from "@/components/app-header"
import { Button } from "@/components/ui/button"
import { AlertSelect } from "./alert-select"
import { AlertDialog, type DialogRequest } from "./alert-dialog"
import {
  AlertForm,
  canSubmit,
  type AlertDraft,
  type FormState,
} from "./alert-form"
import {
  conditionName,
  levelRule,
  setPickedPrice,
  signature,
  leaves,
  type PickTarget,
} from "./conditions"
import { fixtureRule, fixturePreview } from "./conditions/fixtures"
import {
  AlertManager,
  filterRows,
  type AlertRow,
  type ManagerAction,
} from "./manager"
import { managerFixture } from "./manager/fixtures"
import { AlertHistory, AlertNotifications, type HistoryTarget } from "./history"
import { historyFixture } from "./history/fixtures"
import { TelegramReview } from "./history/telegram-review"
import { expiryAt, localInput } from "./expiry"
import { alertCopy } from "./copy"
import { AlertPanel, type PanelView } from "./panel"
import {
  CrosshairAlertAction,
  AlertPriceBand,
  priceMarks,
} from "./chart-alerts"
import type { ChartAlertSlot } from "../market-chart-workbench"
import { ReviewChart } from "./review-chart"

const formStates =
  "create cooldown edit edit-paused conflict conflict-mobile duplicate submitting server-error invalid quota quota-over advanced event-time event-wait event-skipped waiting missing-preview not not-unknown nested contradictory always always-event repeated or-true and-false route-off unconfigured edit-triggered draft-toast custom".split(
    " "
  )
const prices: Record<string, number> = {
  "BTC/USDT": 96320,
  "ETH/USDT": 3380,
  SPY: 695,
  AAPL: 270,
}
function draftFor(row: AlertRow): AlertDraft {
  return {
    ...row,
    version: row.version ?? 1,
    mode: "edit",
    automatic: row.automatic ?? false,
    expiry: row.expiresAt
      ? { preset: "custom", local: localInput(new Date(row.expiresAt)) }
      : { preset: "never", local: "" },
  }
}

export function AlertReview({ scenario }: { scenario: string }) {
  const { locale: lang } = useLocalization(),
    t = alertCopy(lang)
  const [workspace, setWorkspace] = useState(
    scenario === "crypto" ? "Crypto Desk" : "US Market Watch"
  )
  const [visited, setVisited] = useState<string[]>([])
  return (
    <SidebarProvider className="h-dvh min-h-0 overflow-hidden">
      <AppSidebar
        user={{ imageUrl: "", fullName: "Tam Duong", username: "tam" }}
        isAuthenticated
        permissions={[DEV_AUTH_PERMISSION]}
        isP0FixtureMode
      />
      <SidebarInset className="min-h-0 min-w-0 overflow-hidden">
        <AppHeader
          toggleLabel={t("chart")}
          workspace={
            <AlertSelect
              label={t("workspace")}
              className="md:w-52"
              options={["US Market Watch", "Crypto Desk"].map((value) => ({
                value,
                label: value,
              }))}
              value={workspace}
              onChange={(next) => {
                setVisited((prev) => [...prev, workspace])
                setWorkspace(next)
              }}
            />
          }
          notes={null}
        />
        {scenario === "telegram" ? (
          <div className="overflow-auto p-5">
            <TelegramReview lang={lang} />
          </div>
        ) : (
          <ReviewSession
            visited={visited.includes(workspace)}
            key={workspace}
            scenario={
              workspace === "Crypto Desk"
                ? "crypto"
                : scenario === "crypto"
                  ? "manager"
                  : scenario
            }
          />
        )}
      </SidebarInset>
    </SidebarProvider>
  )
}

export function ReviewSession({
  chart,
  scenario: s,
  visited,
}: {
  scenario: string
  visited: boolean
  chart?: {
    symbol?: string
    workspace?: string
    source?: string
    price?: number
    precision?: number
    render: (slot: ChartAlertSlot) => React.ReactNode
    focusAsset: (symbol: string) => void
  }
}) {
  const { locale: lang } = useLocalization(),
    t = alertCopy(lang)
  const preset = s === "missing-preview" ? "missing" : s
  const initial = useMemo(
    () =>
      managerFixture(
        s === "edit-paused"
          ? "paused-cooldown"
          : s === "quota-over"
            ? "over"
            : s === "missing-preview"
              ? "missing"
              : formStates.includes(s) &&
                  ![
                    "quota",
                    "edit",
                    "conflict",
                    "conflict-mobile",
                    "edit-triggered",
                    "duplicate",
                  ].includes(s)
                ? "paused"
                : s,
        lang
      ),
    [s, lang]
  )
  const [rows, setRows] = useState(initial.rows)
  const usage = {
    ...initial.usage,
    workspace: chart?.workspace ?? initial.usage.workspace,
    active: rows.filter((x) => x.status === "active").length,
  }
  const { workspace } = usage
  const [sampleSymbol, setSymbol] = useState(initial.chartAsset)
  const symbol = chart?.symbol ?? sampleSymbol
  const [filter, setFilter] = useState(() =>
    chart && s === "closed"
      ? { ...initial.filter, asset: "all" }
      : initial.filter
  )
  const [selected, setSelected] = useState(initial.selectedId)
  const [state, setState] = useState(initial.state)
  const history = useMemo(
    () => historyFixture(s === "crypto" ? "missed" : s, lang, workspace),
    [s, lang, workspace]
  )
  const [target, setTarget] = useState<HistoryTarget | undefined>(
    history.target
  )
  const [historyState, setHistoryState] = useState(history.state)
  const [overview, setOverview] = useState(
    !chart && (s.startsWith("missed") || s === "overview-toast")
  )
  const [calendar, setCalendar] = useState(false)
  const [view, setView] = useState<PanelView | null>(
    s.startsWith("history")
      ? "history"
      : formStates.includes(s)
        ? "form"
        : s.startsWith("toast") || s === "closed"
          ? null
          : "alerts"
  )
  const [now, setNow] = useState(() => Date.now())
  const [snapshot, setSnapshot] = useState(preset)
  const [formState, setFormState] = useState<FormState>(
    s.startsWith("conflict")
      ? "conflict"
      : s === "submitting"
        ? "pending"
        : s === "server-error"
          ? "error"
          : s === "duplicate"
            ? "duplicate"
            : "ready"
  )
  const chartPrice = chart?.price?.toFixed(chart.precision ?? 4)
  function createDraft(scenario: string): AlertDraft {
    const live = chart && scenario === "create"
    const asset = live ? symbol : sampleSymbol
    const rule = live
      ? levelRule(chartPrice ?? "", "touch")
      : scenario === "invalid"
        ? levelRule("-1")
        : scenario === "quota"
          ? levelRule("98023", "touch")
          : scenario === "duplicate"
            ? levelRule("97000", "crossAbove")
            : scenario === "create" && asset !== "BTC/USDT"
              ? levelRule(String(prices[asset] ?? 100), "touch")
              : fixtureRule(scenario)
    const custom = scenario.startsWith("event-")
    return {
      id: "new",
      name: custom
        ? scenario === "event-time"
          ? "BTC breakout"
          : "BTC momentum at close"
        : conditionName(rule, asset, lang),
      asset,
      source: live
        ? (chart.source ?? t("missing"))
        : asset.includes("/")
          ? "Binance Spot"
          : "NYSE Arca",
      rule,
      status: "active",
      frequency: ["cooldown", "event-time"].includes(scenario)
        ? "every"
        : "once",
      cooldown: "5m",
      telegram: false,
      mode: "create",
      automatic: !custom,
      expiry: { preset: scenario === "custom" ? "custom" : "never", local: "" },
    }
  }
  const [draft, setDraft] = useState<AlertDraft | null>(() => {
    if (!formStates.includes(s)) return null
    if (s.startsWith("conflict"))
      return {
        ...draftFor(rows[0]),
        name: "BTC breakout watch",
        rule: s === "conflict-mobile" ? fixtureRule(s) : rows[0].rule,
      }
    if (s.startsWith("edit"))
      return {
        ...draftFor(rows[0]),
        telegram: s === "edit",
        frequency: s === "edit-triggered" ? "once" : "every",
      }
    return createDraft(preset)
  })
  const draftPrice =
    draft && chart && draft.asset === chart.symbol
      ? chart.price
      : draft
        ? prices[draft.asset]
        : undefined
  const duplicate =
    draft && draft.mode === "create" && leaves(draft.rule).length === 1
      ? rows.find(
          (r) =>
            r.asset === draft.asset &&
            r.status === "active" &&
            leaves(r.rule).length === 1 &&
            signature(leaves(r.rule)[0]) === signature(leaves(draft.rule)[0])
        )
      : undefined
  const [dialog, setDialog] = useState<DialogRequest | null>(() =>
    s === "quota" && draft
      ? { kind: "quota", row: draft }
      : s === "renew"
        ? { kind: "renew", row: rows[2] }
        : s === "delete"
          ? { kind: "delete", row: rows[0] }
          : null
  )
  const [pick, setPick] = useState<PickTarget>()
  const [latest, setLatest] = useState({ price: "99000", version: 2 })
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000)
    const skip =
      s === "event-wait"
        ? setTimeout(() => setSnapshot("event-skipped"), 1000)
        : undefined
    const version = s.startsWith("conflict")
      ? setTimeout(() => setLatest({ price: "99500", version: 3 }), 500)
      : undefined
    return () => {
      clearInterval(timer)
      clearTimeout(skip)
      clearTimeout(version)
    }
  }, [s])
  function cancel() {
    setPick(undefined)
    setDraft(null)
    setFormState("ready")
    setView("alerts")
  }
  function close() {
    setPick(undefined)
    setView(null)
    setSelected(null)
    document
      .querySelectorAll<HTMLButtonElement>('[aria-controls="chart-alerts"]')
      .forEach((b) => {
        if (b.offsetWidth) b.focus()
      })
  }
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (
        e.key !== "Escape" ||
        (e.defaultPrevented && !pick && !selected) ||
        dialog ||
        !view ||
        Array.from(
          document.querySelectorAll<HTMLElement>(
            '[role="listbox"],[role="dialog"],[role="menu"]'
          )
        ).some((el) => el.getClientRects().length > 0)
      )
        return
      if (chart && pick) setPick(undefined)
      else if (view === "form") cancel()
      else if (selected) setSelected(null)
      else close()
    }
    document.addEventListener("keydown", escape)
    return () => document.removeEventListener("keydown", escape)
  }, [dialog, view, selected, chart, pick])
  function change(row: AlertRow) {
    setRows((prev) => prev.map((r) => (r.id === row.id ? row : r)))
  }
  function focus(row: AlertRow | null) {
    if (row?.inWatchlist === false) {
      setDialog({ kind: s === "watchlist-full" ? "watchFull" : "removed", row })
      return
    }
    setSelected(row?.id ?? null)
    if (row && chart) chart.focusAsset(row.asset)
    else if (row) setSymbol(row.asset)
  }
  function action(kind: ManagerAction, row: AlertRow) {
    if (kind === "edit") {
      setDraft(draftFor(row))
      setFormState("ready")
      setView("form")
      return
    }
    if (kind === "delete" || kind === "renew") {
      setDialog({ kind, row })
      return
    }
    if (kind === "dismiss") {
      change({ ...row, completedWhileEditing: false })
      return
    }
    if (kind !== "pause") {
      if (row.inWatchlist === false) {
        focus(row)
        return
      }
      if (usage.active >= usage.limit) {
        setDialog({ kind: "full", row })
        return
      }
    }
    change({
      ...row,
      status: kind === "pause" ? "paused" : "active",
      completedWhileEditing: false,
    })
  }
  function save(d: AlertDraft, paused = false, swap?: string) {
    const time = Date.now()
    if (
      !canSubmit(d, formState, time, fixturePreview(snapshot, d.rule, lang))
    ) {
      setNow(time)
      return
    }
    if (
      swap &&
      (usage.active !== usage.limit ||
        !rows.some((r) => r.id === swap && r.status === "active"))
    )
      return
    const { mode, expiry, ...configuration } = d
    const expiresAt = expiryAt(expiry, time)
    if (expiresAt === null) {
      setNow(Date.now())
      return
    }
    const triggered =
      s === "edit-triggered" &&
      d.version === 1 &&
      d.id === "breakout" &&
      d.status === "active"
    const previous = rows.find((row) => row.id === d.id)
    const changed =
      previous && JSON.stringify(previous.rule) !== JSON.stringify(d.rule)
    const saved: AlertRow = {
      ...configuration,
      version: (d.version ?? 0) + 1,
      movement: changed ? undefined : d.movement,
      cooldownUntil: changed ? undefined : d.cooldownUntil,
      id: mode === "create" ? crypto.randomUUID() : d.id,
      status: triggered ? "completed" : paused ? "paused" : d.status,
      completedWhileEditing: triggered,
      expiresAt,
    }
    setRows((prev) =>
      mode === "edit"
        ? prev.map((r) => (r.id === saved.id ? saved : r))
        : [
            saved,
            ...prev.map((r) =>
              r.id === swap ? { ...r, status: "paused" as const } : r
            ),
          ]
    )
    setFilter({ asset: saved.asset, status: "all" })
    setSelected(saved.id)
    cancel()
  }
  function confirm(value?: string) {
    if (!dialog) return
    const { kind, row } = dialog
    if (kind === "quota" && draft) save(draft, !value, value)
    if (kind === "delete") {
      setRows(rows.filter((r) => r.id !== row.id))
      setSelected(null)
      if (draft?.id === row.id) cancel()
    }
    if (kind === "renew" && value && Date.parse(value) <= Date.now()) {
      setNow(Date.now())
      return
    }
    if (kind === "renew" && value)
      change({ ...row, status: "paused", expiresAt: value })
    if (kind === "removed") {
      const restored = { ...row, inWatchlist: true }
      change(restored)
      focus(restored)
    }
    if (kind === "watchFull" && !chart) setOverview(true)
    if (kind === "pick" && draft && pick && draftPrice !== undefined) {
      const rule = setPickedPrice(
        draft.rule,
        pick,
        chart?.symbol === draft.asset ? (chartPrice ?? "") : String(draftPrice)
      )
      setDraft({
        ...draft,
        rule,
        name: draft.automatic
          ? conditionName(rule, draft.asset, lang)
          : draft.name,
      })
    }
    setDialog(null)
  }
  const notifications = !visited && state === "ready" && (
    <AlertNotifications
      besidePanel={!!view && !overview}
      lang={lang}
      workspace={workspace}
      events={history.notices}
      missed={history.missed}
      onOpen={(next) => {
        setOverview(false)
        setTarget(next)
        setCalendar(false)
        setView("history")
      }}
    />
  )
  const assets = [
    ...new Set([
      "BTC/USDT",
      "ETH/USDT",
      ...rows.filter((r) => r.inWatchlist !== false).map((r) => r.asset),
      symbol,
    ]),
  ]
  const tracked = [
    { asset: "ETH/USDT", name: "Ethereum", type: "CRYPTO" },
    { asset: "SPY", name: "SPDR S&P 500 ETF Trust", type: "ETF" },
    { asset: "BTC/USDT", name: "Bitcoin", type: "CRYPTO" },
  ]
  const overviewPage = (
    <div className="space-y-4 overflow-y-auto p-5 max-md:pt-14">
      <h1 className="text-xl font-semibold">{workspace}</h1>
      <h2 className="font-semibold">
        {t("tracked")} · {tracked.length}
      </h2>
      <ul className="max-w-lg divide-y rounded-lg border bg-card">
        {tracked.map(({ asset, name, type }) => (
          <li
            className="flex items-center justify-between gap-2 p-4 text-sm"
            key={asset}
          >
            <div>
              <strong>{asset}</strong>
              <p className="text-xs text-muted-foreground">{name}</p>
            </div>
            <AssetCategoryBadge type={type}>
              {type === "CRYPTO" ? t("crypto") : type}
            </AssetCategoryBadge>
          </li>
        ))}
      </ul>
      <Button onClick={() => setOverview(false)}>{t("chart")}</Button>
    </div>
  )
  const panel = view && (
    <AlertPanel
      lang={lang}
      view={view}
      count={filterRows(rows, filter).length}
      hasDraft={!!draft}
      disabled={state !== "ready" || (!!chart && !chart.symbol && !draft)}
      onClose={close}
      onChange={(tab) => {
        if (tab === "history") setTarget(undefined)
        setView(tab === "alerts" && draft ? "form" : tab)
      }}
      onCreate={() => {
        setDraft(createDraft("create"))
        setFormState("ready")
        setView("form")
      }}
    >
      {chart && (
        <p className="shrink-0 border-b px-4 py-1 text-xs text-muted-foreground">
          {t("sample")}
        </p>
      )}
      {view === "alerts" && (
        <AlertManager
          lang={lang}
          rows={rows}
          usage={usage}
          filter={filter}
          chartAsset={symbol}
          selectedId={selected}
          state={state}
          onFilter={setFilter}
          onFocus={focus}
          onAction={action}
          onRetry={() => {
            setRows(managerFixture("manager", lang).rows)
            setState("ready")
          }}
        />
      )}
      {view === "history" && state !== "ready" && (
        <p role="status" className="p-4">
          {t("missing")}
        </p>
      )}
      {view === "history" && state === "ready" && (
        <AlertHistory
          lang={lang}
          workspace={workspace}
          events={history.events}
          chartAsset={symbol}
          target={target}
          state={historyState}
          route={history.route}
          onRetry={() => setHistoryState("ready")}
        />
      )}
      {view === "form" && draft && (
        <AlertForm
          lang={lang}
          draft={draft}
          state={formState}
          price={draftPrice}
          precision={
            chart?.symbol === draft.asset ? chart?.precision : undefined
          }
          now={now}
          usage={usage}
          advancedEnabled
          preview={fixturePreview(snapshot, draft.rule, lang)}
          route={{
            enabled: s !== "route-off",
            destination: s === "unconfigured" ? null : t("personal"),
            href: "/alert-review?state=telegram",
          }}
          onChange={(next) => {
            setDraft(next)
            if (formState === "duplicate" || formState === "error")
              setFormState("ready")
          }}
          onPick={(target) => {
            setPick(target)
            if (chart && draft.asset !== symbol) chart.focusAsset(draft.asset)
            if (!chart) setDialog({ kind: "pick", row: draft })
          }}
          onCancel={cancel}
          onDelete={() => setDialog({ kind: "delete", row: draft })}
          onReload={() => {
            setDraft({
              ...draftFor(rows[0]),
              rule: levelRule(latest.price, "crossAbove"),
              name: "BTC · " + latest.price,
              version: latest.version,
            })
            setFormState("ready")
          }}
          onExisting={() =>
            duplicate && setDialog({ kind: "existing", row: duplicate })
          }
          onCreate={(d) => {
            if (duplicate && formState !== "duplicate")
              setFormState("duplicate")
            else if (usage.active >= usage.limit)
              setDialog({ kind: "quota", row: d })
            else save(d)
          }}
          onSave={(d) => save(d)}
        />
      )}
      {dialog && (
        <AlertDialog
          lang={lang}
          request={dialog}
          priceAvailable={draftPrice !== undefined}
          usage={usage}
          rows={rows}
          now={now}
          onClose={() => setDialog(null)}
          onConfirm={confirm}
        />
      )}
    </AlertPanel>
  )
  // Fixed positions for visual review only. No projection from market coordinates.
  const overlayRows =
    view === "form" && draft
      ? [draft]
      : rows.filter(
          (row) =>
            row.status === "active" && ["breakout", "retest"].includes(row.id)
        )
  const overlay = (
    <div className="pointer-events-none absolute inset-y-0 right-0 left-10 z-20 overflow-hidden">
      {s === "crosshair" && !draft && (
        <div className="pointer-events-auto absolute top-1/4 right-16">
          <CrosshairAlertAction
            lang={lang}
            price="96500"
            onCreate={(price) => {
              const next = createDraft("create"),
                rule = levelRule(price, "touch")
              setCalendar(false)
              setDraft({
                ...next,
                rule,
                name: conditionName(rule, symbol, lang),
              })
              setView("form")
            }}
          />
        </div>
      )}
      {overlayRows.map((row) => {
        if (row.asset !== symbol) return null
        const marks = priceMarks(row.rule)
        if (!marks.length) return null
        const zone = marks[0].target.field === "lower"
        return (
          <AlertPriceBand
            key={row.id}
            name={
              view === "form"
                ? "C" +
                  (leaves(row.rule).findIndex(
                    (leaf) => leaf.id === marks[0].target.id
                  ) +
                    1)
                : row.name
            }
            selected={selected === row.id}
            muted={
              view !== "form" &&
              overlayRows.some((r) => r.id === selected) &&
              selected !== row.id
            }
            top={zone ? 180 : 82}
            bottom={zone ? 240 : undefined}
            onFocus={() => {
              if (view !== "form") {
                focus(row)
                setCalendar(false)
                setView("alerts")
              }
            }}
          />
        )
      })}
    </div>
  )
  const slot: ChartAlertSlot = {
    panel: chart && pick ? null : panel,
    formOpen: view === "form",
    live: chart
      ? {
          lang,
          selected,
          pick,
          rows: rows.filter((r) => r.asset === symbol && r.status === "active"),
          draft: view === "form" && draft?.asset === symbol ? draft : undefined,
          create:
            draft || !chart.symbol
              ? undefined
              : (price) => {
                  const rule = levelRule(price, "touch")
                  setDraft({
                    ...createDraft("create"),
                    rule,
                    name: conditionName(rule, symbol, lang),
                  })
                  setCalendar(false)
                  setView("form")
                  setFormState("ready")
                },
          focus(row) {
            focus(row)
            setCalendar(false)
            setView("alerts")
          },
          cancelPick() {
            setPick(undefined)
          },
          change(rule) {
            if (draft)
              setDraft({
                ...draft,
                rule,
                name: draft.automatic
                  ? conditionName(rule, draft.asset, lang)
                  : draft.name,
              })
            setPick(undefined)
          },
        }
      : undefined,
    overlay: chart ? undefined : overlay,
    calendarOpen: calendar,
    onCalendarChange: (open) => {
      setPick(undefined)
      setCalendar(open)
      if (open) setView(null)
    },
    onClearFocus: () => setSelected(null),
    toggle: (
      <Button
        variant={view ? "secondary" : "ghost"}
        size="icon-sm"
        aria-expanded={!!view}
        aria-controls="chart-alerts"
        aria-label={t("title")}
        onClick={() => {
          setCalendar(false)
          if (view) close()
          else setView(draft ? "form" : "alerts")
        }}
      >
        <Bell />
      </Button>
    ),
  }
  if (chart)
    return (
      <>
        {notifications}
        {chart.render(slot)}
      </>
    )
  return (
    <>
      {notifications}
      {overview ? (
        overviewPage
      ) : (
        <ReviewChart
          symbol={symbol}
          price={prices[symbol] ?? 100}
          assets={assets}
          onAsset={(asset) => {
            setSymbol(asset)
            setFilter({ ...filter, asset })
            setSelected(null)
          }}
          alerts={slot}
        />
      )}
    </>
  )
}
