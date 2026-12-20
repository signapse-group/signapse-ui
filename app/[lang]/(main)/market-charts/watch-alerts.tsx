"use client"

import {
  useImperativeHandle,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type Ref,
} from "react"
import { LocalizedLink } from "@/components/localized-link"
import { SignalBuilder } from "./signal-builder"
import { Bell } from "lucide-react"
import {
  signalV2,
  signalSnapshot,
  validParameter,
  type SignalSnapshot,
} from "@/app/lib/signal-engine/v2"
import { useLocalization } from "@/app/lib/i18n/provider"
import {
  type Task,
  type Analysis,
  analysis,
  snapshot,
  type Command,
  type Scope,
  type Target,
  type Impact,
  fixtureMarket,
} from "@/app/lib/watch-alerts"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog"
import { useOverlayPortalContainer } from "@/components/ui/overlay-portal-container"
import {
  alertCommand,
  readAlerts,
  readSignal,
  deleteDrawings,
  readImpact,
  WatchError,
} from "./watch-alert-client"

type Selection = { drawingId: string; version: number; setRevision: number }
type Decision = Command<"drawing-delete">["choices"][number]["decision"]
type Pending = { action: "cancel" | "resend"; task: Task }
export type WatchHandle = { remove: (target: Target) => void }
type Props = {
  ref: Ref<WatchHandle>
  scope: Scope
  symbol: string
  getSelection: () => Selection | null
  reload: () => Promise<void>
}

export function WatchAlerts({
  ref,
  scope,
  symbol,
  getSelection,
  reload,
}: Props) {
  const { locale, dictionary, formatDateTime, formatMessage } =
    useLocalization()
  const t = dictionary.marketCharts.watchAlerts
  const market = fixtureMarket(signalV2 ? 2 : scope.assetId)
  const btc = market?.priceBasis === "LAST"
  const [target, setTarget] = useState<SignalSnapshot["target"]>(null)
  const [grants, setGrants] = useState<{
    background: boolean
    autoSend: boolean
  }>()
  const [sharedConsent, setSharedConsent] = useState(false)
  const [form, setForm] = useState<SignalSnapshot["monitorForm"]>()
  const streamEpoch = useRef(0)
  const [deniedAccess, setDeniedAccess] = useState(false)
  function updateTasks(fresh: Task[]) {
    setTasks((old) => {
      const prior = new Map(old.map((item) => [item.id, item]))
      return fresh.map((next) => {
        const prev = prior.get(next.id)
        if (!prev) return next
        return prev.control > next.control || prev.revision > next.revision
          ? prev
          : next
      })
    })
  }
  function applySnapshot(data: SignalSnapshot) {
    setGrants({ background: data.background, autoSend: data.autoSend })
    setForm(data.monitorForm)
    setTarget(data.background && data.autoSend ? data.target : null)
    updateTasks(data.tasks)
  }
  const rule = (basis: Task["priceBasis"]) =>
    formatMessage(t.rule, { basis: basis === "LAST" ? t.last : t.bid })
  const portal = useOverlayPortalContainer()
  const [open, setOpen] = useState(false)
  const [tasks, setTasks] = useState<Task[]>([])
  const [selection, setSelection] = useState<Selection | null>(null)
  const [monitor, setMonitor] = useState(false)
  const [buffer, setBuffer] = useState("0.30")
  const [previewBars, setPreviewBars] = useState(4)
  const [tolerance, setTolerance] = useState("0.25")
  const invalidParams =
    signalV2 &&
    btc &&
    monitor &&
    (!form ||
      form.fields.some(
        (field) =>
          field.name !== "bars" &&
          !validParameter(field.name === "buffer" ? buffer : tolerance, field)
      ))
  const [primary, setPrimary] = useState<Analysis | null>(null)
  const [interrupted, setInterrupted] = useState(false)
  const [hours, setHours] = useState("24")
  const [language, setLanguage] = useState(locale)
  const [preview, setPreview] = useState<{
    command: Command<"preview">
    result: Task
    requestId: string
    previous?: Task
  } | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  const [impact, setImpact] = useState<{
    target: Target
    result: Impact
  } | null>(null)
  const [choices, setChoices] = useState<Record<string, Decision>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const lock = useRef(false)
  const retry = useRef<{ key: string; id: string } | null>(null)
  function requestId(key: string) {
    if (retry.current?.key !== key)
      retry.current = { key, id: crypto.randomUUID() }
    return retry.current.id
  }
  async function run(work: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError("")
    try {
      await work()
    } catch (e) {
      const code = e instanceof WatchError ? e.status : 0
      const denied = code === 401 || code === 403 || code === 404
      if (denied || code === 409) {
        setTasks([])
        if (denied) {
          streamEpoch.current++
          setDeniedAccess(true)
          setGrants(undefined)
          setTarget(null)
          setSharedConsent(false)
        }
        setSelection(null)
        setPreview(null)
        setPending(null)
        setImpact(null)
        retry.current = null
      }
      setError(denied ? t.denied : code === 409 ? t.conflict : t.error)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  function refresh() {
    void run(async () => {
      if (signalV2) {
        const authorized = await readSignal(scope)
        setDeniedAccess(false)
        applySnapshot(authorized)
        return
      }
      const fresh = await readAlerts(scope)
      setDeniedAccess(false)
      updateTasks(fresh)
    })
  }
  const refreshOnResume = useEffectEvent(refresh)
  const streamedSnapshot = useEffectEvent(applySnapshot)
  useEffect(() => {
    if (!open) return
    const reconnect = () => {
      if (!document.hidden) refreshOnResume()
    }
    window.addEventListener("online", reconnect)
    document.addEventListener("visibilitychange", reconnect)
    return () => {
      window.removeEventListener("online", reconnect)
      document.removeEventListener("visibilitychange", reconnect)
    }
  }, [open])
  useEffect(() => {
    if (!open || deniedAccess || !btc || typeof EventSource === "undefined") return
    const epoch = streamEpoch.current
    let closed = false
    const feed = new EventSource(
      `/api/${signalV2 ? "signal-engine/v2" : "watch-alerts"}/events?workspaceId=${scope.workspaceId}&assetId=${scope.assetId}`
    )
    feed.addEventListener("snapshot", (event) => {
      if (closed || epoch !== streamEpoch.current) return
      try {
        if (signalV2) {
          streamedSnapshot(signalSnapshot.parse(JSON.parse(event.data)))
          setInterrupted(false)
          return
        }
        const data = snapshot.parse(JSON.parse(event.data))
        if (
          data.tasks.some(
            (task) =>
              task.streamId !== market?.streamId ||
              task.priceBasis !== market.priceBasis ||
              task.symbol !== market.symbol
          )
        )
          throw new Error()
        setInterrupted(false)
        setPrimary(data.primary)
        updateTasks(data.tasks)
      } catch {
        setInterrupted(true)
      }
    })
    feed.onerror = () => {
      if (closed || epoch !== streamEpoch.current) return
      setInterrupted(true)
      refreshOnResume()
    }
    return () => {
      closed = true
      feed.close()
    }
  }, [open, deniedAccess, scope.workspaceId, scope.assetId, market, btc])
  function subscribe() {
    void run(async () => {
      const response = await fetch("/api/watch-alerts/primary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(scope),
      })
      if (!response.ok) throw new WatchError(response.status)
      setPrimary(analysis.parse(await response.json()))
    })
  }
  useImperativeHandle(ref, () => ({
    remove(target) {
      setOpen(true)
      setImpact(null)
      setPreview(null)
      setPending(null)
      setChoices({})
      setSelection(null)
      void run(async () =>
        setImpact({ target, result: await readImpact(target) })
      )
    },
  }))
  function show(value: boolean) {
    if (lock.current) return
    setOpen(value)
    if (value) {
      setPrimary(null)
      setInterrupted(false)
      setPreview(null)
      setSelection(getSelection())
      setImpact(null)
      setPending(null)
      setTasks([])
      refresh()
    }
  }
  function inspect(previous?: Task) {
    if (!selection) return
    if (signalV2 && !target) {
      setError(t.routeRequired)
      return
    }
    setSharedConsent(false)
    const expires = new Date(Date.now() + Number(hours) * 3_600_000)
    if (!previous && !Number.isFinite(expires.getTime())) {
      setError(t.deadline)
      return
    }
    const command = {
      ...scope,
      ...selection,
      ...(monitor && !previous && btc
        ? {
            monitor: {
              buffer,
              tolerance,
              ...(signalV2 ? { previewBars } : {}),
            },
          }
        : {}),
      requestId: crypto.randomUUID(),
      deadline: previous?.deadline ?? expires.toISOString(),
      language: previous?.language ?? language,
      destination: signalV2 ? target!.destination : "fixture-private",
      ...(previous ? { id: previous.id, control: previous.control } : {}),
    }
    void run(async () => {
      const result = await alertCommand("preview", command)
      if (
        (signalV2 && !result.sourceGeneration) ||
        result.drawingId !== selection.drawingId ||
        result.version !== selection.version ||
        result.setRevision !== selection.setRevision
      )
        throw new WatchError(409)
      if (
        command.monitor &&
        (!result.analysis?.digest ||
          (signalV2 && result.analysis.digest !== form?.digest))
      )
        throw new WatchError(409)
      setPreview({ command, result, requestId: crypto.randomUUID(), previous })
    })
  }
  function save() {
    if (!preview) return
    void run(async () => {
      const { requestId } = preview
      const command = {
        ...preview.command,
        ...(signalV2 ? { sourceGeneration: preview.result.sourceGeneration } : {}),
        ...(signalV2 && sharedConsent ? { sharedOptIn: true } : {}),
      }
      if ("id" in command)
        await alertCommand("rebind", { ...command, requestId, confirmed: true })
      else
        await alertCommand("create", {
          ...command,
          ...(command.monitor
            ? {
                monitor: {
                  ...command.monitor,
                  digest: preview.result.analysis?.digest ?? undefined,
                },
              }
            : {}),
          requestId,
          confirmed: true,
        })
      setPreview(null)
      updateTasks(await readAlerts(scope))
    })
  }
  function control(
    action: "pause" | "resume" | "mute" | "unmute" | "resend" | "cancel",
    item: Task
  ) {
    void run(async () => {
      const command = {
        ...scope,
        id: item.id,
        control: item.control,
        requestId: requestId([item.id, item.control, action].join(":")),
      }
      if (action === "resend")
        await alertCommand(action, { ...command, confirmed: true })
      else await alertCommand(action, command)
      setPending(null)
      updateTasks(await readAlerts(scope))
    })
  }
  function remove(unlinkedOnly: boolean) {
    if (!impact) return
    const data = {
      ...impact.target,
      unlinkedOnly,
      choices: unlinkedOnly
        ? []
        : impact.result.tasks.map(({ id, control }) => ({
            id,
            control,
            decision: choices[id],
          })),
    }
    void run(async () => {
      await deleteDrawings({
        ...data,
        requestId: requestId(JSON.stringify(data)),
      })
      setImpact(null)
      await reload()
      setOpen(false)
    })
  }
  function time(instant: string) {
    return formatDateTime(instant, {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      fractionalSecondDigits: 3,
      timeZoneName: "short",
    })
  }
  function reviewInfo(value: Analysis) {
    const stages: Record<string, string> = {
      CONTEXT: t.context,
      PREVIEW: t.preview,
      BREAKOUT: t.breakout,
      RETEST: t.retest,
      RETEST_MET: t.matched,
      READY: t.aiPending,
      CALLING: t.aiPending,
      DECIDED: t.aiPending,
      COMMITTED: t.reviewed,
      UNKNOWN: t.UNKNOWN,
      STALE: t.stale,
      BLOCKED: t.BLOCKED,
      CANCELLED: t.CANCELLED,
    }
    return (
      <div className="space-y-1 text-sm" role="status">
        <p>
          {stages[value.stage] ?? t.UNKNOWN}
          {value.version > 0 ? ` · v${value.version}` : ""}
        </p>
        {value.history && (
          <div className="rounded border p-2 wrap-anywhere">
            <p>{t.simulated}</p>
            <p>
              {time(value.history.start)} · {value.history.bars} × M15
            </p>
            <p>
              {value.history.outcome === "COMPLETED"
                ? t.replayMatch
                : value.history.outcome === "ACTIVE"
                  ? value.history.level
                    ? t.retest
                    : t.breakout
                  : value.history.outcome === "UNKNOWN"
                    ? t.pendingSource
                    : t[value.history.outcome]}
            </p>
            {value.history.level && (
              <p>
                {t.captured} {value.history.level} · ATR {value.history.atr}
              </p>
            )}
            <p>
              {t.captureTime} · {time(value.history.cutoff)}
            </p>
          </div>
        )}
        {value.closed && (
          <details className="wrap-anywhere">
            <summary className="cursor-pointer">
              {t.engineInputs} · {value.closed.close}
            </summary>
            <p>{time(value.closed.end)}</p>
            <p>
              {t.engineSeed} · {time(value.closed.seed)}
            </p>
            {value.closed.atr14 && <p>ATR14 · {value.closed.atr14}</p>}
            {value.closed.ema20 && <p>EMA20 · {value.closed.ema20}</p>}
          </details>
        )}
        {value.level && (
          <p>
            {t.captured} {value.level} · ATR {value.atr}
          </p>
        )}
        {value.gate === "G07_UNVERIFIED" && <p>{t.gateBlocked}</p>}
        {["UNVERIFIED", "CHECK_AT_REVIEW"].includes(value.gate) &&
          value.digest && <p>{t.checkAtReview}</p>}
        {value.gate.startsWith("BLOCKED") && value.digest && (
          <p>
            {value.gate.includes("WAIT_FULL_M5")
              ? t.waitFullBar
              : t.blockedReview}
          </p>
        )}
        {value.summary && value.summary !== "PILOT_OBSERVATION" && (
          <p>{value.summary}</p>
        )}
        {value.entry && <p>{value.entry}</p>}
      </div>
    )
  }
  function details(item: Task) {
    return (
      <div className="space-y-1 text-sm break-words">
        <p className="font-medium tabular-nums">
          {item.lower} – {item.upper} · {t[item.status]}
        </p>
        <p className="text-xs wrap-anywhere text-muted-foreground">
          {item.symbol} · {item.streamId}
        </p>
        <p className="text-xs text-muted-foreground">
          {item.status !== "PREVIEW" && <span>#{item.id.slice(-8)} · </span>}
          {item.drawingId
            ? `${t.source} ${item.drawingId.slice(-8)} v${item.version}`
            : t.fixed}{" "}
          · {t.deadline} {time(item.deadline)}
        </p>
        <p>
          {signalV2
            ? target?.destination === item.destination
              ? target.label
              : t.previousRoute
            : item.destination}{" "}
          · {item.language.toUpperCase()}
        </p>
        {item.analysis && (
          <>
            <p className="font-medium">{t.monitorTask} · Breakout & Retest</p>
            {reviewInfo(item.analysis)}
          </>
        )}
        {item.changed && <p>{t.changed}</p>}
        {item.muted && (
          <p>{item.status === "ACTIVE" && !item.gap ? t.muted : t.mutedOnly}</p>
        )}
        {item.status !== "PREVIEW" && (
          <p>
            {item.verified ? `${t.verified} ${time(item.verified)}` : t.waiting}
          </p>
        )}
        {item.analysis?.stoppedAt && (
          <p role="status">{t.monitoringStopped} · {time(item.analysis.stoppedAt)}</p>
        )}
        {item.gap && item.gap !== "USER_STOP" && (
          <p role="status">
            {item.gap === "WARM_UP"
              ? t.warm
              : item.gap === "STALE"
                ? t.stale
                : item.gap === "RECOVERING"
                  ? t.sync
                  : t.gap}{" "}
            · {item.gap}
          </p>
        )}
        {item.occurred && (!item.analysis || item.analysis.entry) && (
          <p>
            {item.analysis ? t.confirmedAt : t.entered} {time(item.occurred)}
          </p>
        )}
        {!!item.deliveries?.length && (
          <details>
            <summary className="cursor-pointer">{t.recentDelivery}</summary>
            <ol className="divide-y">
              {item.deliveries.map((record, i) => (
                <li key={i} className="space-y-1 py-2">
                  <p>
                    {time(record.occurred)}
                    {record.resend && " · " + t.manualRetry}
                  </p>
                  {record.status && (
                    <p>
                      {t[record.status]} · {t.attempts} {record.attempts}
                    </p>
                  )}
                  {record.reason && <p>{t.decisionReason[record.reason]}</p>}
                  {record.retryAt && (
                    <p>
                      {t.nextTry} · {time(record.retryAt)}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </details>
        )}
        {item.delivery && (
          <p>
            {t.delivery} · {t[item.delivery]} · {t.attempts} {item.attempts}
          </p>
        )}
      </div>
    )
  }
  const actions = "flex flex-wrap gap-2"
  const card = "min-w-0 space-y-3 rounded-lg border p-3"
  if (!market) return null
  return (
    <Dialog open={open} onOpenChange={show}>
      <DialogTrigger
        id={`watch-alerts-${scope.workspaceId}-${scope.assetId}`}
        render={
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            title={t.title}
            aria-label={t.title}
          />
        }
      >
        <Bell aria-hidden="true" />
      </DialogTrigger>
      <DialogContent
        portalContainer={portal}
        closeLabel={dictionary.common.close}
        className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle>
            {impact ? t.impact : t.title} · {symbol}
          </DialogTitle>
          <DialogDescription>{signalV2 ? t.center : t.note}</DialogDescription>
        </DialogHeader>
        {signalV2 && btc && !impact && !deniedAccess && (
          <SignalBuilder key={`${scope.workspaceId}-${scope.assetId}`} scope={scope} target={target} form={form} />
        )}
        {busy && <p role="status">{t.sync}</p>}
        {error && <p role="alert">{error}</p>}
        <fieldset disabled={busy} className="grid min-w-0 gap-3">
          {impact ? (
            <>
              <p>
                {"drawingId" in impact.target
                  ? `${t.source} ${impact.target.drawingId.slice(-8)} v${impact.target.version}`
                  : dictionary.marketCharts.drawings.clearAllDescription}
              </p>
              {!impact.result.canRetain && impact.result.tasks.length > 0 && (
                <p>{t.retainDenied}</p>
              )}
              {impact.result.tasks.map((item) => (
                <section key={item.id} className={card}>
                  {details(item)}
                  <label>
                    {t.choose}
                    <select
                      className="w-full rounded-md border bg-background p-2"
                      value={choices[item.id] ?? ""}
                      onChange={(e) =>
                        setChoices({
                          ...choices,
                          [item.id]: e.target.value as Decision,
                        })
                      }
                    >
                      <option value="" disabled>
                        {t.choose}
                      </option>
                      {impact.result.canRetain && (
                        <option value="RETAIN">{t.retain}</option>
                      )}
                      <option value="PAUSE">{t.pause}</option>
                      <option value="CANCEL">{t.cancel}</option>
                    </select>
                  </label>
                </section>
              ))}
              <div className={actions}>
                {!("drawingId" in impact.target) &&
                  impact.result.unlinked > 0 &&
                  impact.result.tasks.length > 0 && (
                    <Button
                      className="h-auto whitespace-normal"
                      variant="outline"
                      onClick={() => remove(true)}
                    >
                      {t.unused}
                    </Button>
                  )}
                <Button
                  variant="destructive"
                  onClick={() => remove(false)}
                  disabled={impact.result.tasks.some(
                    (item) => !choices[item.id]
                  )}
                >
                  {t.remove}
                </Button>
              </div>
            </>
          ) : pending ? (
            <>
              <p role="alert">
                {pending.action === "resend"
                  ? t.duplicate
                  : pending.task.status === "COMPLETED"
                    ? t.stopMonitoringWarning
                    : t.cancelWarning}
              </p>
              {details(pending.task)}
              <div className={actions}>
                <Button variant="outline" onClick={() => setPending(null)}>
                  {t.back}
                </Button>
                <Button onClick={() => control(pending.action, pending.task)}>
                  {t.confirm}
                </Button>
              </div>
            </>
          ) : preview ? (
            <>
              <p>
                {preview.result.analysis
                  ? t.monitorRule
                  : rule(preview.result.priceBasis)}
              </p>
              {preview.previous && (
                <>
                  <section className={card}>
                    {details(preview.previous)}
                  </section>
                  <p>{t.rebase}</p>
                </>
              )}
              {preview.command.monitor && (
                <p className="text-sm tabular-nums">
                  {t.buffer} {preview.command.monitor.buffer} · {t.tolerance}{" "}
                  {preview.command.monitor.tolerance}
                </p>
              )}
              {details(preview.result)}
              {preview.result.priceHistory && (
                <div
                  className="space-y-1 rounded border p-2 text-sm wrap-anywhere"
                  role="status"
                >
                  <p>{t.simulated}</p>
                  {preview.result.priceHistory.trades === 0 ? (
                    <p>{t.pendingSource}</p>
                  ) : (
                    <>
                      <p>
                        {t.tradeSample} · {preview.result.priceHistory.trades}
                      </p>
                      <p>
                        LAST · {preview.result.priceHistory.last} ·{" "}
                        {time(preview.result.priceHistory.lastAt!)}
                      </p>
                      {preview.result.priceHistory.enteredAt ? (
                        <p>
                          {t.entered}{" "}
                          {time(preview.result.priceHistory.enteredAt)} ·{" "}
                          {preview.result.priceHistory.price} · #
                          {preview.result.priceHistory.tradeId}
                        </p>
                      ) : (
                        <p>{t.noEntrySample}</p>
                      )}
                    </>
                  )}
                  <p>
                    {t.captureTime} · {time(preview.result.priceHistory.cutoff)}
                  </p>
                </div>
              )}
              {signalV2 && target && target.type !== "PRIVATE" && (
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    checked={sharedConsent}
                    onChange={(e) => setSharedConsent(e.target.checked)}
                  />
                  {t.consent} · {target.type} · {target.label}
                </label>
              )}
              <div className={actions}>
                <Button variant="outline" onClick={() => setPreview(null)}>
                  {t.back}
                </Button>
                <Button
                  onClick={save}
                  disabled={
                    signalV2 &&
                    ((!!preview.command.monitor &&
                      form?.digest !== preview.result.analysis?.digest) ||
                      !target ||
                      target.destination !== preview.command.destination ||
                      (target.type !== "PRIVATE" && !sharedConsent))
                  }
                >
                  {"id" in preview.command ? t.rebind : t.create}
                </Button>
              </div>
            </>
          ) : (
            <>
              {btc && (
                <>
                  {interrupted && <p role="status">{t.disconnected}</p>}
                  {signalV2 ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span role="status">
                        {!grants
                          ? t.pendingSource
                          : !grants.background
                            ? t.backgroundRequired
                            : !grants.autoSend
                              ? t.autoRequired
                              : target
                                ? target.label + " · " + target.type
                                : t.routeRequired}
                      </span>
                      <LocalizedLink
                        href="/telegram"
                        className="underline underline-offset-4"
                      >
                        {t.telegramSettings}
                      </LocalizedLink>
                    </div>
                  ) : (
                    <section className={card}>
                      <p className="font-medium">{t.shared}</p>
                      {primary && reviewInfo(primary)}
                      <Button variant="outline" onClick={subscribe}>
                        {t.viewShared}
                      </Button>
                    </section>
                  )}
                  {selection && (
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={monitor}
                        onChange={(e) => setMonitor(e.target.checked)}
                      />
                      {t.monitor}
                    </label>
                  )}
                </>
              )}
              <p>{monitor && btc ? t.monitorRule : rule(market.priceBasis)}</p>
              {selection ? (
                <section className={card}>
                  {monitor && btc && (
                    <div className="grid grid-cols-2 gap-2">
                      {signalV2 ? (
                        (form?.fields.map((field) => {
                          if (field.name === "bars")
                            return (
                              <p className="col-span-2" key={field.name}>
                                {t.retestWindow} · {field.fixed} × M15
                              </p>
                            )
                          const value =
                            field.name === "buffer" ? buffer : tolerance
                          return (
                            <label key={field.name}>
                              {t[field.name]}
                              <Input
                                type="number"
                                min={field.min}
                                max={field.max}
                                step={field.step}
                                value={value}
                                aria-invalid={!validParameter(value, field)}
                                onChange={(e) =>
                                  (field.name === "buffer"
                                    ? setBuffer
                                    : setTolerance)(e.target.value)
                                }
                              />
                              <span className="text-xs">
                                {field.min}–{field.max} {field.unit} ·{" "}
                                {t.increment} {field.step}
                              </span>
                            </label>
                          )
                        }) ?? <p>{t.pendingSource}</p>)
                      ) : (
                        <>
                          <label>
                            {t.buffer}
                            <Input
                              type="number"
                              min={0.2}
                              max={0.5}
                              step={0.05}
                              value={buffer}
                              onChange={(e) => setBuffer(e.target.value)}
                            />
                          </label>
                          <label>
                            {t.tolerance}
                            <Input
                              type="number"
                              min={0.05}
                              max={0.5}
                              step={0.05}
                              value={tolerance}
                              onChange={(e) => setTolerance(e.target.value)}
                            />
                          </label>
                        </>
                      )}
                      {signalV2 && (
                        <label className="col-span-2">
                          {t.previewBars}
                          <select
                            className="ml-2 rounded border bg-background p-1"
                            value={previewBars}
                            onChange={(e) =>
                              setPreviewBars(Number(e.target.value))
                            }
                          >
                            {[2, 3, 4].map((n) => (
                              <option key={n} value={n}>
                                {n}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <label>
                      {t.hours}
                      <Input
                        type="number"
                        min={1}
                        value={hours}
                        onChange={(e) => setHours(e.target.value)}
                      />
                    </label>
                    <label>
                      {t.language}
                      <select
                        className="h-9 w-full rounded-md border bg-background px-2"
                        value={language}
                        onChange={(e) =>
                          setLanguage(e.target.value === "vi" ? "vi" : "en")
                        }
                      >
                        <option value="vi">
                          {dictionary.locale.vietnameseName}
                        </option>
                        <option value="en">{dictionary.locale.english}</option>
                      </select>
                    </label>
                  </div>
                  <Button
                    disabled={
                      (signalV2 && (!target || interrupted)) ||
                      invalidParams ||
                      !Number.isSafeInteger(Number(hours)) ||
                      Number(hours) < 1
                    }
                    onClick={() => inspect()}
                  >
                    {t.preview}
                  </Button>
                </section>
              ) : (
                <p>{t.pick}</p>
              )}
              <div>
                <Button variant="outline" onClick={refresh}>
                  {t.refresh}
                </Button>
              </div>
              {!busy && !error && !tasks.length && <p>{t.empty}</p>}
              {tasks.map((item) => (
                <section key={item.id} className={card}>
                  {details(item)}
                  {item.status === "COMPLETED" &&
                    item.analysis?.entry &&
                    !["INVALIDATE", "EXPIRE", "COMPLETE", "BLOCK_CONFIRM"].includes(item.analysis.entry) && (
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => setPending({ action: "cancel", task: item })}
                      >
                        {t.stopMonitoring}
                      </Button>
                    )}
                  {["ACTIVE", "PAUSED", "BLOCKED"].includes(item.status) && (
                    <div className={actions}>
                      {item.status !== "BLOCKED" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            control(
                              item.status === "PAUSED" ? "resume" : "pause",
                              item
                            )
                          }
                        >
                          {item.status === "PAUSED" ? t.resume : t.pause}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          control(item.muted ? "unmute" : "mute", item)
                        }
                      >
                        {item.muted ? t.unmute : t.mute}
                      </Button>
                      {selection && !item.analysis && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => inspect(item)}
                        >
                          {t.change}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() =>
                          setPending({ action: "cancel", task: item })
                        }
                      >
                        {t.cancel}
                      </Button>
                    </div>
                  )}
                  {item.delivery === "UNKNOWN" && (
                    <Button
                      onClick={() =>
                        setPending({ action: "resend", task: item })
                      }
                    >
                      {t.resend}
                    </Button>
                  )}
                </section>
              ))}
            </>
          )}
        </fieldset>
      </DialogContent>
    </Dialog>
  )
}
