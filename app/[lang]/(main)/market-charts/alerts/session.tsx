"use client"
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { Bell } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useLocalization } from "@/app/lib/i18n/provider"
import type { ChartAlertSlot } from "../market-chart-workbench"
import {
  createAlert,
  loadAlerts,
  updateAlert,
  transitionAlert,
  renewAlert,
} from "./action"
import {
  editDraft,
  cloneDraft,
  expireRows,
  updateRequest,
  useAlertClock,
} from "./lifecycle"
import type { Expiry } from "./expiry"
import type { ManagerAction, AlertRow } from "./manager"
import {
  newerAlert,
  encodeFrequency,
  encodeRule,
  type SavedAlert,
} from "./contract"
import { AlertDialog } from "./alert-dialog"
import { expiryRequest } from "./expiry"
import { useConditionPreview } from "./conditions/live"
import { AlertForm, type AlertDraft } from "./alert-form"
import { AlertManager, type ManagerFilter } from "./manager"
import { AlertPanel } from "./panel"
import { LiveHistory, type HistoryRequest } from "./history/live"
import { useAlertNavigation } from "./navigation"
import { filterRows } from "./manager"
import { managerCopy } from "./manager/copy"
import { alertCopy } from "./copy"
import { conditionName, levelRule, type PickTarget } from "./conditions"

type Snapshot = Awaited<ReturnType<typeof loadAlerts>> | { kind: "loading" }
type Draft = AlertDraft & { assetId: number }
type Props = {
  onNavigate?: (id: number) => void
  userId?: number
  workspaceId: number
  assetId?: number
  symbol?: string
  chartReady?: boolean
  price?: number
  precision?: number | null
  render: (slot: ChartAlertSlot) => ReactNode
}
const all: ManagerFilter = { asset: "all", status: "all" }
function latest(previous: Snapshot, next: Snapshot): Snapshot {
  if (previous.kind !== "ready" || next.kind !== "ready") return next
  const known = new Map(previous.rows.map((row) => [row.id, row]))
  return {
    ...next,
    rows: next.rows.map((row) => newerAlert(known.get(row.id), row)),
  }
}
function restoreTrigger() {
  const triggers = document.querySelectorAll<HTMLButtonElement>(
    '[aria-controls="chart-alerts"]'
  )
  Array.from(triggers)
    .find((button) => button.getClientRects().length)
    ?.focus({ preventScroll: true })
}
async function read(id: number, userId?: number, detailId?: string | null) {
  try {
    return await loadAlerts(id, detailId ? Number(detailId) : undefined, userId)
  } catch {
    return { kind: "error" as const }
  }
}
export function AlertSession({
  onNavigate,
  userId,
  workspaceId,
  assetId,
  symbol,
  chartReady,
  price,
  precision,
  render,
}: Props) {
  const { locale: lang } = useLocalization()
  const t = alertCopy(lang)
  const [snapshot, setSnapshot] = useState<Snapshot>({ kind: "loading" })
  const [calendar, setCalendar] = useState(false)
  const [linesHidden, setLinesHidden] = useState(false)
  const [open, setOpen] = useState(false)
  const [history, setHistory] = useState<HistoryRequest>()
  const hideHistory = useCallback(() => setHistory(undefined), [])
  const [draft, setDraft] = useState<Draft>()
  const [selection, setSelection] = useState<string | null>(null)
  const [temporary, setTemporary] = useState<SavedAlert>()
  const select = useCallback(
    (id: string | null) => {
      setSelection(id)
      setTemporary(undefined)
    },
    [setTemporary]
  )
  const [filter, setFilter] = useState(all)
  const [pick, setPick] = useState<PickTarget>()
  const [duplicate, setDuplicate] = useState<SavedAlert>()
  const [quota, setQuota] = useState(false)
  const [slot, setSlot] = useState<"paused" | number>()
  const [savedRefreshFailed, setSavedRefreshFailed] = useState(false)
  const [details, setDetails] = useState(false)
  const [pending, setPending] = useState(false)
  const locked = useRef(false)
  const writeGeneration = useRef(0)
  // Closing a stale draft must not count as reviewing the newer configuration.
  const staleDeletes = useRef(new Map<string, number>())
  const [conflict, setConflict] = useState(false)
  const [completed, setCompleted] = useState<string[]>([])
  const [prompt, setPrompt] = useState<{
    kind: "renew" | "delete" | "full"
    row: SavedAlert
  }>()
  const [activation, setActivation] = useState<{
    action: "resume" | "reactivate"
    row: SavedAlert
    duplicate: SavedAlert
  }>()
  const [actionError, setActionError] = useState<string>()
  const knownDuplicates = useRef(new Set<string>())
  const [uncertain, setUncertain] = useState(false)
  const [message, setMessage] = useState<string>()
  const [field, setField] = useState<string>()
  const [stale, setStale] = useState(false)
  const [retry, setRetry] = useState(0)
  const now = useAlertClock(
    snapshot.kind === "ready" ? snapshot.rows : [],
    !!draft || !!prompt
  )
  const data = snapshot.kind === "ready" ? expireRows(snapshot, now) : undefined
  const rows =
    data?.rows.map((row) =>
      completed.includes(row.id) && row.status === "completed"
        ? { ...row, completedWhileEditing: true }
        : row
    ) ?? []
  const selected =
    selection && filterRows(rows, filter).some((row) => row.id === selection)
      ? selection
      : null
  if (data && selection && !selected) select(null)
  const current = draft?.assetId === assetId
  const activeDraft = open && !history && draft && current ? draft : undefined
  const picking = !!(activeDraft && pick)
  const denyAccess = useCallback(
    (kind: "permission" | "unavailable" = "permission") => {
      writeGeneration.current++
      if (prompt?.kind === "delete") setOpen(true)
      setFilter(all)
      setUncertain(false)
      setPrompt(undefined)
      setActivation(undefined)
      setConflict(false)
      setActionError(undefined)
      setCompleted([])
      setSelection(null)
      setTemporary(undefined)
      setQuota(false)
      setSlot(undefined)
      setDraft(undefined)
      setHistory(undefined)
      setStale(false)
      knownDuplicates.current.clear()
      setSnapshot({ kind })
      setDetails(false)
      setDuplicate(undefined)
      setPick(undefined)
      setSavedRefreshFailed(false)
    },
    [
      prompt?.kind,
      setOpen,
      setTemporary,
      setPick,
      setFilter,
      setDraft,
      setPrompt,
      setActivation,
      setDuplicate,
      setHistory,
    ]
  )
  const livePreview = useConditionPreview(
    workspaceId,
    data && open ? draft : undefined,
    lang,
    userId,
    denyAccess
  )
  const navigation = useAlertNavigation({
    lang,
    userId,
    workspaceId,
    assetId,
    onNavigate,
    select,
    denyAccess,
    rows,
    usage: data?.usage,
  })
  const { cancel: cancelNavigation, checking } = navigation
  const suspended =
    pending ||
    (uncertain && snapshot.kind !== "loading") ||
    snapshot.kind === "permission" ||
    snapshot.kind === "unavailable"
  useEffect(() => {
    function showHistory(event: Event) {
      if (
        !(event instanceof CustomEvent) ||
        !userId ||
        event.detail?.userId !== userId ||
        event.detail?.workspaceId !== workspaceId ||
        pending ||
        details ||
        prompt ||
        quota ||
        suspended
      )
        return
      event.preventDefault()
      cancelNavigation()
      setPick(undefined)
      setCalendar(false)
      setOpen(true)
      setHistory({ target: event.detail.target })
    }
    window.addEventListener("alert-history-open", showHistory)
    function denied() {
      denyAccess()
    }
    window.addEventListener("alert-history-denied", denied)
    return () => {
      window.removeEventListener("alert-history-open", showHistory)
      window.removeEventListener("alert-history-denied", denied)
    }
  }, [
    userId,
    workspaceId,
    pending,
    details,
    prompt,
    quota,
    cancelNavigation,
    suspended,
    denyAccess,
  ])
  const chartFilter: ManagerFilter = symbol
    ? { asset: symbol, assetId, status: "all" }
    : all
  const detailId = details ? duplicate?.id : draft ? undefined : selected
  useEffect(() => {
    if (suspended) return
    let live = true
    let reading = false
    async function refresh() {
      if (reading || locked.current || document.hidden) return
      reading = true
      const generation = writeGeneration.current
      const result = await read(workspaceId, userId, detailId)
      reading = false
      if (!live || locked.current || writeGeneration.current !== generation)
        return
      if (result.kind === "permission" || result.kind === "unavailable") {
        denyAccess(result.kind)
        return
      }
      setStale(result.kind === "error")
      setSnapshot((old) =>
        result.kind === "error" && old.kind === "ready"
          ? old
          : latest(old, result)
      )
      if (result.kind === "ready") {
        setSavedRefreshFailed(false)
        setDuplicate((old) => {
          if (!old) return old
          const item = result.rows.find((row) => row.id === old.id)
          return item ? newerAlert(old, item) : old
        })
      }
    }
    void refresh()
    const timer = window.setInterval(refresh, 10000)
    window.addEventListener("online", refresh)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      live = false
      window.clearInterval(timer)
      window.removeEventListener("online", refresh)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [workspaceId, userId, retry, detailId, suspended, chartReady, denyAccess])
  const reset = useCallback(() => {
    setQuota(false)
    setSlot(undefined)
    setMessage(undefined)
    setField(undefined)
    setDuplicate(undefined)
    setDetails(false)
    setPick(undefined)
  }, [setPick])
  const closeDraft = useCallback(() => {
    reset()
    setConflict(false)
    setTemporary(undefined)
    setDraft(undefined)
    setUncertain(false)
  }, [reset, setTemporary])
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (
        e.key !== "Escape" ||
        pending ||
        details ||
        document.querySelector(
          '[role="listbox"],[role="dialog"],[role="alertdialog"],[role="menu"]'
        )
      )
        return
      cancelNavigation()
      if (checking) return
      if (history) {
        hideHistory()
        setOpen(false)
        restoreTrigger()
      } else if (pick) setPick(undefined)
      else if (open && draft) {
        if (duplicate) setDuplicate(undefined)
        else closeDraft()
      } else if (selected) select(null)
      else if (open) {
        setOpen(false)
        restoreTrigger()
      }
    }
    document.addEventListener("keydown", escape)
    return () => document.removeEventListener("keydown", escape)
  }, [
    open,
    pick,
    selected,
    select,
    draft,
    pending,
    details,
    duplicate,
    closeDraft,
    checking,
    cancelNavigation,
    history,
    hideHistory,
  ])
  function begin(value?: string) {
    hideHistory()
    cancelNavigation()
    if (!assetId || !symbol || draft || pending) return
    const rule = levelRule(
      value ?? price?.toFixed(precision ?? 4) ?? "",
      "touch"
    )
    reset()
    select(null)
    setCalendar(false)
    setOpen(true)
    setDraft({
      id: "new",
      assetId,
      asset: symbol,
      rule,
      name: conditionName(rule, symbol, lang),
      mode: "create",
      automatic: true,
      expiry: { preset: "never", local: "" },
      status: "active",
      frequency: "once",
      cooldown: "5m",
      telegram: false,
    })
  }
  function change(next: AlertDraft) {
    if (!draft || pending || uncertain) return
    reset()
    setDraft({ ...next, assetId: draft.assetId })
  }
  function showSaved(id: string) {
    hideHistory()
    closeDraft()
    setFilter(all)
    select(id)
    setOpen(true)
  }
  async function reconcile() {
    if (!draft || locked.current) return
    const generation = ++writeGeneration.current
    locked.current = true
    setPending(true)
    const result = await read(workspaceId, userId)
    if (generation !== writeGeneration.current) {
      locked.current = false
      setPending(false)
      return
    }
    if (result.kind === "ready") {
      const expiry = expiryRequest(draft.expiry)
      const matches = result.rows.filter(
        (row) =>
          row.assetId === draft.assetId &&
          !knownDuplicates.current.has(row.id) &&
          !rows.some((old) => old.id === row.id) &&
          JSON.stringify(encodeRule(row.rule)) ===
            JSON.stringify(encodeRule(draft.rule)) &&
          row.telegram === draft.telegram &&
          row.expiration === expiry.expiration &&
          (!expiry.expiresAt ||
            Date.parse(row.expiresAt ?? "") === Date.parse(expiry.expiresAt)) &&
          (slot === "paused"
            ? row.status === "paused"
            : row.status !== "paused") &&
          (typeof slot !== "number" ||
            result.rows.some(
              (r) => r.id === String(slot) && r.status === "paused"
            )) &&
          row.frequency === draft.frequency &&
          (draft.frequency === "once" || row.cooldown === draft.cooldown) &&
          row.name === draft.name.trim()
      )
      setSnapshot((old) => latest(old, result))
      setUncertain(false)
      setDuplicate(undefined)
      if (matches.length === 1) showSaved(matches[0].id)
      else setMessage(t("error"))
    } else if (result.kind !== "error") denyAccess(result.kind)
    else setMessage(t("uncertain"))
    locked.current = false
    setPending(false)
  }
  async function submit(choice = slot) {
    if (!draft || !data || locked.current || uncertain) return
    if (choice === undefined && data.usage.active >= data.usage.limit) {
      setQuota(true)
      return
    }
    setQuota(false)
    setSlot(choice)
    const generation = ++writeGeneration.current
    locked.current = true
    setPending(true)
    setMessage(undefined)
    try {
      const result = await createAlert(
        workspaceId,
        {
          assetId: draft.assetId,
          name: draft.name.trim(),
          condition: encodeRule(draft.rule),
          ...(draft.telegram ? { telegram: true } : {}),
          ...(draft.expiry.preset === "never"
            ? {}
            : expiryRequest(draft.expiry)),
          ...encodeFrequency(draft),
          ...(duplicate ? { confirmDuplicate: true } : {}),
        },
        choice,
        userId
      )
      if (generation !== writeGeneration.current) return
      setDuplicate(undefined)
      switch (result.kind) {
        case "duplicate":
          // A 200 may identify a row created in another tab since the last list read.
          // Remember it before confirmation so a later reconciliation cannot count it as new.
          knownDuplicates.current.add(result.row.id)
          setDuplicate(result.row)
          break
        case "created": {
          const updated = await read(workspaceId, userId)
          if (generation !== writeGeneration.current) return
          setSavedRefreshFailed(updated.kind === "error")
          setSnapshot((old) => latest(old, updated))
          if (updated.kind === "permission" || updated.kind === "unavailable") {
            denyAccess(updated.kind)
            closeDraft()
          } else showSaved(result.row.id)
          break
        }
        case "unavailable":
        case "permission":
          denyAccess(result.kind)
          break
        case "ASSET_NOT_FOUND":
        case "NOT_IN_WATCHLIST":
          setMessage(t("notListed"))
          break
        case "UNSUPPORTED_SOURCE":
          setMessage(t("unsupported"))
          break
        case "TELEGRAM_NOT_CONFIGURED":
          setMessage(t("telegramRequired"))
          break
        case "SLOT_CHANGED":
        case "OVER_LIMIT":
        case "QUOTA_EXCEEDED": {
          setSlot(undefined)
          setMessage(t("full"))
          const updated = await read(workspaceId, userId)
          if (generation !== writeGeneration.current) return
          if (updated.kind === "ready")
            setSnapshot((old) => latest(old, updated))
          else if (updated.kind !== "error") denyAccess(updated.kind)
          break
        }
        case "INVALID_FIELD":
          setField(result.field)
          setMessage(t("invalidField"))
          break
        case "unknown":
          setUncertain(true)
          setMessage(t("uncertain"))
          break
        default:
          setSlot(undefined)
          setMessage(t("error"))
      }
    } catch {
      setUncertain(true)
      setMessage(t("uncertain"))
    } finally {
      locked.current = false
      setPending(false)
    }
  }
  function edit(row: SavedAlert, clone = false) {
    if (row.status === "expired") return
    hideHistory()
    cancelNavigation()
    reset()
    const staleVersion = staleDeletes.current.get(row.id)
    if (!clone && staleVersion !== undefined && row.version > staleVersion)
      staleDeletes.current.delete(row.id)
    setConflict(!clone && staleDeletes.current.has(row.id))
    setActionError(undefined)
    setDraft(clone ? cloneDraft(row) : editDraft(row))
    if (clone) select(null)
    setOpen(true)
    setCalendar(false)
    setTemporary(undefined)
  }
  async function reload() {
    if (!draft || locked.current) return
    const generation = ++writeGeneration.current
    locked.current = true
    setPending(true)
    const result = await read(workspaceId, userId, draft.id)
    locked.current = false
    setPending(false)
    if (generation !== writeGeneration.current) return
    if (result.kind === "permission" || result.kind === "unavailable")
      denyAccess(result.kind)
    else if (result.kind === "ready") {
      setSnapshot(result)
      const row = result.rows.find((r) => r.id === draft.id)
      if (row && row.status !== "expired") edit(row)
      else setMessage(t("mustRenew"))
    } else setMessage(managerCopy[lang].error)
  }
  function act(action: ManagerAction, item: AlertRow) {
    if (locked.current) return
    cancelNavigation()
    setActionError(undefined)
    setActivation(undefined)
    const row = rows.find((r) => r.id === item.id)
    if (!row) return
    if (action === "edit" || action === "clone") edit(row, action === "clone")
    else if (
      action === "delete" &&
      staleDeletes.current.has(row.id) &&
      row.status !== "expired"
    )
      edit(row)
    else if (action === "dismiss")
      setCompleted((list) => list.filter((id) => id !== row.id))
    else if (action === "delete" || action === "renew")
      setPrompt({ kind: action, row })
    else void mutate(action, row)
  }
  async function mutate(
    action: "edit" | "delete" | "pause" | "resume" | "reactivate" | "renew",
    row: AlertRow,
    expiry?: Expiry,
    confirmDuplicate = false,
    moved?: ReturnType<typeof editDraft>
  ) {
    if (
      !data ||
      !row.version ||
      locked.current ||
      (action === "edit" && conflict)
    )
      return
    const generation = ++writeGeneration.current
    locked.current = true
    setPending(true)
    setMessage(undefined)
    setActionError(undefined)
    setActivation(undefined)
    const failure = t(action === "delete" ? "deleteUnknown" : "uncertain")
    const args = [workspaceId, Number(row.id), row.version] as const
    if (moved) setTemporary(moved)
    const editing = moved ?? draft
    const report = action === "edit" && !moved ? setMessage : setActionError
    try {
      const result =
        action === "edit" && editing
          ? await updateAlert(
              ...args,
              updateRequest(editing, !moved && !!duplicate),
              userId
            )
          : action === "renew" && expiry
            ? await renewAlert(...args, expiryRequest(expiry), userId)
            : action === "edit" || action === "renew"
              ? undefined
              : await transitionAlert(...args, action, confirmDuplicate, userId)
      if (!result || generation !== writeGeneration.current) return
      setDuplicate(undefined)
      switch (result.kind) {
        case "permission":
        case "unavailable":
          denyAccess(result.kind)
          return
        case "STALE_REVISION":
          if (action === "delete") staleDeletes.current.set(row.id, row.version)
          if (
            action === "delete" &&
            !editing &&
            prompt &&
            prompt.row.status !== "expired"
          ) {
            edit(prompt.row)
            setConflict(true)
            setPrompt(undefined)
          } else if (editing) {
            if (moved) setDraft(moved)
            setConflict(true)
            setPrompt(undefined)
          } else report(t("conflict"))
          return
        case "duplicate": {
          if (action === "edit") {
            if (moved) setDraft(moved)
            setDuplicate(result.row)
          } else if (action === "resume" || action === "reactivate") {
            const original = rows.find((r) => r.id === row.id)
            if (original)
              setActivation({ action, row: original, duplicate: result.row })
          }
          return
        }
        case "deleted":
        case "saved": {
          if (result.kind === "deleted") staleDeletes.current.delete(row.id)
          const saved = result.kind === "saved" ? result.row : undefined
          const changed =
            action === "edit" &&
            row.status === "active" &&
            saved?.status === "completed"
          setCompleted((old) =>
            changed
              ? [...old.filter((x) => x !== row.id), row.id]
              : old.filter((x) => x !== row.id)
          )
          setSnapshot((old) => {
            if (old.kind !== "ready") return old
            const previous = old.rows.find((r) => r.id === row.id)
            const delta =
              Number(saved?.status === "active") -
              Number(previous?.status === "active")
            return {
              ...old,
              usage: {
                ...old.usage,
                active: Math.max(0, old.usage.active + delta),
              },
              rows: saved
                ? old.rows.map((r) => (r.id === row.id ? saved : r))
                : old.rows.filter((r) => r.id !== row.id),
            }
          })
          if (changed) setFilter((old) => ({ ...old, status: "all" }))
          if (!saved && selected === row.id) select(null)
          if (saved && action === "edit" && !moved) select(saved.id)
          setPrompt(undefined)
          closeDraft()
          return
        }
        case "OVER_LIMIT":
        case "QUOTA_EXCEEDED": {
          const original = rows.find((r) => r.id === row.id)
          if (original) setPrompt({ kind: "full", row: original })
          return
        }
        case "EXPIRED":
          report(t("mustRenew"))
          return
        case "INVALID_STATUS":
          report(t("changedStatus"))
          return
        case "NOT_IN_WATCHLIST":
        case "ASSET_NOT_FOUND":
          if (action === "resume" || action === "reactivate")
            void navigation.focus(row)
          report(t("notListed"))
          return
        case "UNSUPPORTED_SOURCE":
          report(t("unsupported"))
          return
        case "TELEGRAM_NOT_CONFIGURED":
          report(t("telegramRequired"))
          return
        case "INVALID_FIELD":
          if (action === "edit") setField(result.field)
          report(t(action === "renew" ? "invalid" : "invalidField"))
          return
        default:
          report(failure)
      }
    } catch {
      report(failure)
    } finally {
      if (moved) setTemporary(undefined)
      locked.current = false
      setPending(false)
      setRetry((n) => n + 1)
    }
  }
  function commitMove(item: AlertRow, rule: AlertRow["rule"]) {
    const row = rows.find((r) => r.id === item.id)
    if (
      !row ||
      !row.version ||
      row.version !== item.version ||
      row.id !== selected ||
      row.assetId !== assetId ||
      row.status === "expired"
    )
      return
    const automaticLang = (["vi", "en"] as const).find(
      (locale) => row.name === conditionName(row.rule, row.asset, locale)
    )
    const name = automaticLang
      ? conditionName(rule, row.asset, automaticLang)
      : row.name
    const next = { ...row, rule, name }
    hideHistory()
    cancelNavigation()
    setOpen(true)
    setCalendar(false)
    void mutate("edit", row, undefined, false, editDraft(next))
  }

  const existing = duplicate ?? activation?.duplicate
  const confirmation = data && prompt && (
    <AlertDialog
      request={prompt}
      rows={rows}
      usage={data.usage}
      lang={lang}
      now={now}
      pending={pending}
      error={actionError}
      onClose={() => {
        setPrompt(undefined)
        setActionError(undefined)
      }}
      onConfirm={() => {
        if (prompt.kind === "delete") void mutate("delete", prompt.row)
      }}
      onRenew={(expiry) => void mutate("renew", prompt.row, expiry)}
    />
  )
  const panel = open && !picking && (
    <AlertPanel
      lang={lang}
      view={history ? "history" : draft && data ? "form" : "alerts"}
      linesHidden={linesHidden}
      onToggleLines={() => setLinesHidden((hidden) => !hidden)}
      historyEnabled={!!userId && snapshot.kind !== "permission"}
      count={rows.length}
      hasDraft={!!draft && !!data}
      disabled={pending || !data || !assetId || !symbol}
      onClose={() => {
        hideHistory()
        cancelNavigation()
        select(null)
        setOpen(false)
        restoreTrigger()
      }}
      onCreate={() => begin()}
      onChange={(view) => {
        cancelNavigation()
        if (view === "history") setHistory({})
        else hideHistory()
      }}
    >
      {navigation.feedback}
      {data && !history && actionError && !prompt && (
        <p className="px-3 py-2 text-sm text-destructive" role="alert">
          {actionError}
        </p>
      )}
      {data && !history && activation && (
        <div className="space-y-2 p-3 text-sm">
          <p role="alert">{t("duplicate")}</p>
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setDetails(true)}
            >
              {t("existing")}
            </Button>
            <Button
              size="sm"
              onClick={() =>
                void mutate(activation.action, activation.row, undefined, true)
              }
            >
              {t("activateAnyway")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setActivation(undefined)}
            >
              {t("cancel")}
            </Button>
          </div>
        </div>
      )}
      {stale && data && (
        <p
          className="px-3 py-1 text-sm text-(color:--badge-warning-fg)"
          role="alert"
        >
          {managerCopy[lang].error}
        </p>
      )}
      {savedRefreshFailed && (
        <p className="p-3 text-sm" role="status">
          {t("savedRefreshFailed")}
        </p>
      )}
      {history && userId ? (
        <LiveHistory
          lang={lang}
          userId={userId}
          workspaceId={workspaceId}
          workspace={data?.usage.workspace ?? ""}
          chartId={assetId}
          chartAsset={symbol}
          assets={rows}
          target={history.target}
          onDenied={() => denyAccess()}
        />
      ) : draft && data ? (
        <AlertForm
          lang={lang}
          draft={{
            ...draft,
            cooldownUntil:
              draft.cooldownUntil && Date.parse(draft.cooldownUntil) > now
                ? draft.cooldownUntil
                : undefined,
          }}
          now={now}
          price={current ? price : undefined}
          precision={current ? (precision ?? 4) : undefined}
          usage={data.usage}
          preview={livePreview.preview}
          state={
            pending
              ? "pending"
              : conflict
                ? "conflict"
                : duplicate
                  ? "duplicate"
                  : "ready"
          }
          live={{
            message: uncertain ? (message ?? t("uncertain")) : message,
            field: field ?? livePreview.field,
            checking: livePreview.checking,
            onFollowLive: livePreview.followLive,
            check: uncertain ? reconcile : undefined,
            onBack: reset,
          }}
          route={{
            enabled: false,
            destination: null,
            scope: userId ? { userId, workspaceId } : undefined,
          }}
          advancedEnabled
          onChange={change}
          onPick={
            !uncertain && current && (chartReady || price != null)
              ? (target) => setPick(target)
              : undefined
          }
          onCancel={closeDraft}
          onDelete={() =>
            draft.version &&
            setPrompt({
              kind: "delete",
              row: { ...draft, version: draft.version },
            })
          }
          onSave={() => void mutate("edit", draft)}
          onReload={reload}
          onExisting={() => setDetails(true)}
          onCreate={() => submit()}
        />
      ) : (
        <AlertManager
          lang={lang}
          rows={rows}
          usage={data?.usage ?? { workspace: "", active: 0, limit: 0 }}
          chartAsset={symbol ?? ""}
          chartAssetId={assetId}
          selectedId={selected}
          state={snapshot.kind}
          filter={filter}
          onFilter={(next) => {
            cancelNavigation()
            setFilter(next)
            if (!filterRows(rows, next).some((row) => row.id === selected))
              select(null)
          }}
          onFocus={(row) => {
            if (!pending) void navigation.focus(row)
          }}
          onAction={act}
          onRetry={() => {
            setSnapshot({ kind: "loading" })
            setRetry((x) => x + 1)
          }}
        />
      )}
      {data && draft && quota && data.usage.active >= data.usage.limit && (
        <AlertDialog
          lang={lang}
          now={now}
          request={{ kind: "quota", row: draft }}
          usage={data.usage}
          rows={rows}
          onClose={() => setQuota(false)}
          onConfirm={(id) => void submit(id ? Number(id) : "paused")}
        />
      )}
      {confirmation}
      {data && existing && details && (
        <AlertDialog
          lang={lang}
          now={now}
          request={{ kind: "existing", row: existing }}
          usage={data.usage}
          rows={rows}
          onConfirm={() => {}}
          onClose={() => setDetails(false)}
        />
      )}
    </AlertPanel>
  )
  const canActOnChart =
    !pending && !draft && !prompt && !activation && !linesHidden
  const slotProps: ChartAlertSlot = {
    drawingGuard: navigation.drawingGuard,
    panel,
    overlay: !open && confirmation,
    formOpen: !!draft && !!data && !history,
    calendarOpen: calendar,
    onCalendarChange(value) {
      if (pending) return
      hideHistory()
      cancelNavigation()
      setCalendar(value)
      setPick(undefined)
      if (value) setOpen(false)
    },
    toggle: (
      <Button
        size="icon-sm"
        variant={open ? "secondary" : "ghost"}
        aria-expanded={open}
        aria-label={t("title")}
        aria-controls="chart-alerts"
        disabled={pending}
        onClick={() => {
          hideHistory()
          cancelNavigation()
          if (!open && !draft) setFilter(chartFilter)
          setCalendar(false)
          setPick(undefined)
          setOpen(!open)
          select(null)
        }}
      >
        <Bell />
      </Button>
    ),
    onClearFocus: () => {
      if (prompt) return
      cancelNavigation()
      select(null)
    },
    live: {
      lang,
      selected,
      rows: linesHidden
        ? []
        : rows
            .filter(
              (row) =>
                (row.status === "active" || row.id === selected) &&
                row.assetId === assetId
            )
            .map((row) =>
              temporary?.id === row.id &&
              temporary.version === row.version &&
              selected === row.id
                ? temporary
                : row
            ),
      commit: canActOnChart ? commitMove : undefined,
      remove: (item) => {
        if (
          canActOnChart &&
          item.id === selected &&
          item.assetId === assetId &&
          item.status !== "expired" &&
          rows.some((r) => r.id === item.id && r.version === item.version)
        )
          act("delete", item)
      },
      edit: (item) => {
        const row = rows.find((r) => r.id === item.id)
        if (!pending && row) edit(row)
      },
      draft: pending || uncertain || !data ? undefined : activeDraft,
      pick: picking ? pick : undefined,
      create:
        !draft && assetId && symbol && snapshot.kind !== "permission"
          ? begin
          : undefined,
      focus(row) {
        if (!draft) {
          hideHistory()
          cancelNavigation()
          if (
            !open ||
            !filterRows(rows, filter).some((item) => item.id === row.id)
          )
            setFilter(chartFilter)
          // The mobile sheet would cover the selected band and its actions.
          setOpen(!window.matchMedia("(max-width: 767px)").matches)
          setCalendar(false)
          if (row.id !== selected) select(row.id)
        }
      },
      change(rule) {
        if (activeDraft)
          change({
            ...activeDraft,
            rule,
            name: activeDraft.automatic
              ? conditionName(rule, activeDraft.asset, lang)
              : activeDraft.name,
          })
      },
      cancelPick() {
        setPick(undefined)
      },
    },
  }
  return <ChartSurface render={render} slot={slotProps} />
}

function ChartSurface({
  render,
  slot,
}: {
  render: Props["render"]
  slot: ChartAlertSlot
}) {
  return render(slot)
}
