"use client"
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { Bell } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useLocalization } from "@/app/lib/i18n/provider"
import type { ChartAlertSlot } from "../market-chart-workbench"
import { createAlert, loadAlerts } from "./action"
import {
  newerAlert,
  encodeFrequency,
  encodeCondition,
  type SavedAlert,
} from "./contract"
import { AlertDialog } from "./alert-dialog"
import { AlertForm, type AlertDraft } from "./alert-form"
import { AlertManager, type ManagerFilter } from "./manager"
import { AlertPanel } from "./panel"
import { managerCopy } from "./manager/copy"
import { alertCopy } from "./copy"
import {
  conditionName,
  leaves,
  levelRule,
  signature,
  type PickTarget,
} from "./conditions"

type Snapshot = Awaited<ReturnType<typeof loadAlerts>> | { kind: "loading" }
type Draft = AlertDraft & { assetId: number }
type Props = {
  workspaceId: number
  assetId?: number
  symbol?: string
  source?: string | null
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
async function read(id: number, detailId?: string | null) {
  try {
    return await loadAlerts(id, detailId ? Number(detailId) : undefined)
  } catch {
    return { kind: "error" as const }
  }
}
export function AlertSession({
  workspaceId,
  assetId,
  symbol,
  source,
  price,
  precision,
  render,
}: Props) {
  const { locale: lang } = useLocalization()
  const t = alertCopy(lang)
  const [snapshot, setSnapshot] = useState<Snapshot>({ kind: "loading" })
  const [calendar, setCalendar] = useState(false)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Draft>()
  const [selected, select] = useState<string | null>(null)
  const [filter, setFilter] = useState(all)
  const [pick, setPick] = useState<PickTarget>()
  const [duplicate, setDuplicate] = useState<SavedAlert>()
  const [savedRefreshFailed, setSavedRefreshFailed] = useState(false)
  const [details, setDetails] = useState(false)
  const [pending, setPending] = useState(false)
  const locked = useRef(false)
  const knownDuplicates = useRef(new Set<string>())
  const [uncertain, setUncertain] = useState(false)
  const [message, setMessage] = useState<string>()
  const [field, setField] = useState<string>()
  const [stale, setStale] = useState(false)
  const [retry, setRetry] = useState(0)
  const data = snapshot.kind === "ready" ? snapshot : undefined
  const rows = data?.rows ?? []
  const current = draft?.assetId === assetId
  const activeDraft = open && draft && current ? draft : undefined
  const picking = !!(activeDraft && pick)
  function denyAccess(kind: "permission" | "unavailable" = "permission") {
    setStale(false)
    knownDuplicates.current.clear()
    setSnapshot({ kind })
    select(null)
    setDetails(false)
    setDuplicate(undefined)
    setPick(undefined)
    setSavedRefreshFailed(false)
  }
  const detailId = details ? duplicate?.id : selected
  const suspended =
    pending ||
    (uncertain && snapshot.kind !== "loading") ||
    snapshot.kind === "permission" ||
    snapshot.kind === "unavailable"
  useEffect(() => {
    if (suspended) return
    let live = true
    let reading = false
    async function refresh() {
      if (reading || locked.current || document.hidden) return
      reading = true
      const result = await read(workspaceId, detailId)
      reading = false
      if (!live || locked.current) return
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
  }, [workspaceId, retry, detailId, suspended, source])
  const reset = useCallback(() => {
    setMessage(undefined)
    setField(undefined)
    setDuplicate(undefined)
    setDetails(false)
    setPick(undefined)
  }, [setPick])
  const closeDraft = useCallback(() => {
    reset()
    setDraft(undefined)
    setUncertain(false)
  }, [reset])
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (
        e.key !== "Escape" ||
        pending ||
        details ||
        document.querySelector('[role="listbox"],[role="dialog"],[role="menu"]')
      )
        return
      if (pick) setPick(undefined)
      else if (open && draft) {
        if (duplicate) setDuplicate(undefined)
        else closeDraft()
      } else if (selected) select(null)
      else setOpen(false)
    }
    document.addEventListener("keydown", escape)
    return () => document.removeEventListener("keydown", escape)
  }, [open, pick, selected, draft, pending, details, duplicate, closeDraft])
  function begin(value?: string) {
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
      source: source || t("defaultSource"),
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
    closeDraft()
    setFilter(all)
    select(id)
    setOpen(true)
  }
  async function reconcile() {
    if (!draft || locked.current) return
    locked.current = true
    setPending(true)
    const result = await read(workspaceId)
    if (result.kind === "ready") {
      const match = result.rows.find(
        (row) =>
          row.assetId === draft.assetId &&
          !knownDuplicates.current.has(row.id) &&
          !rows.some((old) => old.id === row.id) &&
          signature(leaves(row.rule)[0]) === signature(leaves(draft.rule)[0]) &&
          row.frequency === draft.frequency &&
          (draft.frequency === "once" || row.cooldown === draft.cooldown) &&
          row.name === draft.name.trim()
      )
      setSnapshot((old) => latest(old, result))
      setUncertain(false)
      setDuplicate(undefined)
      if (match) showSaved(match.id)
      else setMessage(t("error"))
    } else if (result.kind !== "error") denyAccess(result.kind)
    else setMessage(t("uncertain"))
    locked.current = false
    setPending(false)
  }
  async function submit() {
    if (!draft || !data || locked.current || uncertain) return
    locked.current = true
    setPending(true)
    setMessage(undefined)
    try {
      const result = await createAlert(workspaceId, {
        assetId: draft.assetId,
        name: draft.name.trim(),
        condition: encodeCondition(leaves(draft.rule)[0]),
        ...encodeFrequency(draft),
        ...(duplicate ? { confirmDuplicate: true } : {}),
      })
      setDuplicate(undefined)
      switch (result.kind) {
        case "duplicate":
          // A 200 may identify a row created in another tab since the last list read.
          // Remember it before confirmation so a later reconciliation cannot count it as new.
          knownDuplicates.current.add(result.row.id)
          setDuplicate(result.row)
          break
        case "created": {
          const updated = await read(workspaceId)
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
        case "QUOTA_EXCEEDED": {
          setMessage(t("full"))
          const updated = await read(workspaceId)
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
      }
    } catch {
      setUncertain(true)
      setMessage(t("uncertain"))
    } finally {
      locked.current = false
      setPending(false)
    }
  }
  const [now] = useState(() => Date.now())
  const panel = open && !picking && (
    <AlertPanel
      lang={lang}
      view={draft && data ? "form" : "alerts"}
      historyEnabled={false}
      count={rows.length}
      hasDraft={!!draft && !!data}
      disabled={!data || !assetId || !symbol}
      onClose={() => {
        select(null)
        setOpen(false)
      }}
      onCreate={() => begin()}
      onChange={() => {}}
    >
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
      {draft && data ? (
        <AlertForm
          lang={lang}
          draft={
            current ? { ...draft, source: source || t("defaultSource") } : draft
          }
          now={now}
          price={current ? price : undefined}
          precision={current ? (precision ?? 4) : undefined}
          usage={data.usage}
          state={pending ? "pending" : duplicate ? "duplicate" : "ready"}
          live={{
            message: uncertain ? (message ?? t("uncertain")) : message,
            field,
            check: uncertain ? reconcile : undefined,
            onBack: reset,
          }}
          route={{ enabled: false, destination: null }}
          advancedEnabled={false}
          onChange={change}
          onPick={
            !uncertain && current && source
              ? (target) => setPick(target)
              : undefined
          }
          onCancel={closeDraft}
          onDelete={() => {}}
          onSave={() => {}}
          onReload={() => {}}
          onExisting={() => setDetails(true)}
          onCreate={submit}
        />
      ) : (
        <AlertManager
          lang={lang}
          rows={rows}
          usage={data?.usage ?? { workspace: "", active: 0, limit: 0 }}
          chartAsset={symbol ?? ""}
          selectedId={selected}
          state={snapshot.kind}
          filter={filter}
          onFilter={setFilter}
          onFocus={(row) => select(row?.id ?? null)}
          onRetry={() => {
            setSnapshot({ kind: "loading" })
            setRetry((x) => x + 1)
          }}
        />
      )}
      {data && duplicate && details && (
        <AlertDialog
          lang={lang}
          now={now}
          request={{ kind: "existing", row: duplicate }}
          usage={data.usage}
          rows={rows}
          onConfirm={() => {}}
          onClose={() => setDetails(false)}
        />
      )}
    </AlertPanel>
  )
  return render({
    panel,
    calendarOpen: calendar,
    onCalendarChange(value) {
      if (pending) return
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
          setCalendar(false)
          setPick(undefined)
          setOpen(!open)
          select(null)
        }}
      >
        <Bell />
      </Button>
    ),
    onClearFocus: () => select(null),
    live: {
      lang,
      selected,
      rows: rows.filter(
        (row) => row.status === "active" && row.assetId === assetId
      ),
      draft: pending || uncertain || !data ? undefined : activeDraft,
      pick: picking ? pick : undefined,
      create:
        !draft && assetId && symbol && snapshot.kind !== "permission"
          ? begin
          : undefined,
      focus(row) {
        if (!draft) {
          setOpen(true)
          setCalendar(false)
          select(row.id)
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
  })
}
