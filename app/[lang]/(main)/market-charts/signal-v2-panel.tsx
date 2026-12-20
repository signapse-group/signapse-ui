"use client"

import { useEffect, useRef, useState } from "react"
import { useLocalization } from "@/app/lib/i18n/provider"
import {
  manualOutcome,
  signalSnapshot,
  type SignalSnapshot,
} from "@/app/lib/signal-engine/v2"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { readSignal, WatchError } from "./watch-alert-client"

function older(old: SignalSnapshot | null, next: SignalSnapshot) {
  const a = old?.assessment,
    b = next.assessment
  if (!a) return false
  if (!b) return true
  if (a.generation !== b.generation)
    return (a.generation ?? 0) > (b.generation ?? 0)
  if (a.version !== b.version) return a.version > b.version
  return Boolean(
    a.entry?.lastObservation &&
    b.entry?.lastObservation &&
    Date.parse(a.entry.lastObservation) > Date.parse(b.entry.lastObservation)
  )
}

export function SignalV2Panel({
  workspaceId,
  assetId,
}: {
  workspaceId: number
  assetId: number
}) {
  const { dictionary, formatDateTime } = useLocalization()
  const t = dictionary.marketCharts.watchAlerts
  const [snapshot, setSnapshot] = useState<SignalSnapshot | null>(null)
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const [offline, setOffline] = useState(false)
  const [ready, setReady] = useState(false)
  const [expired, setExpired] = useState(false)
  const [staleEntry, setStaleEntry] = useState<number>()
  const viewer = useRef("")
  const url = "/api/signal-engine/v2"
  useEffect(() => {
    let disposed = false
    let feed: EventSource | undefined
    let heartbeat: ReturnType<typeof setInterval> | undefined
    let serial = 0
    let opened = false
    const scope = { workspaceId, assetId }
    async function presence(action: "OPEN" | "VISIBLE" | "LEAVE", id: string) {
      const response = await fetch(url + "/" + action, {
        method: "POST",
        keepalive: action === "LEAVE",
        headers: { "Content-Type": "application/json" },

        body: JSON.stringify({
          ...scope,
          viewer: id,
          requestId: crypto.randomUUID(),
        }),
      })
      if (!response.ok) throw new WatchError(response.status)
    }
    function clear() {
      serial++
      feed?.close()
      feed = undefined
      clearInterval(heartbeat)
      if (opened) void presence("LEAVE", viewer.current).catch(() => {})
      opened = false
    }
    async function connect() {
      clear()
      setReady(false)
      if (document.hidden) return
      const id = crypto.randomUUID()
      viewer.current = id
      const current = serial
      const valid = () => !disposed && serial === current
      try {
        const state = await readSignal(scope)
        if (!valid()) return
        setSnapshot(state)
        if (!state.primary?.task) await presence("OPEN", id)
        if (!valid()) {
          void presence("LEAVE", id).catch(() => {})
          return
        }
        opened = !state.primary?.task
        setReady(true)
        setError("")
        heartbeat = setInterval(() => {
          if (opened && !document.hidden)
            void presence("VISIBLE", id).catch((error) => {
              if (!valid()) return
              setOffline(true)
              if (
                error instanceof WatchError &&
                [401, 403, 404].includes(error.status)
              ) {
                clear()
                setReady(false)
                setSnapshot(null)
                setError(t.error)
              }
            })
        }, 30000)
        feed = new EventSource(
          `${url}/events?workspaceId=${workspaceId}&assetId=${assetId}`
        )
        feed.addEventListener("snapshot", (event) => {
          if (!valid()) return
          try {
            const next = signalSnapshot.parse(JSON.parse(event.data))
            if (Boolean(next.primary?.task) === opened) {
              void connect()
              return
            }
            setSnapshot((old) => (older(old, next) ? old : next))
            setOffline(false)
          } catch {
            setOffline(true)
          }
        })
        feed.onerror = () => {
          if (!valid()) return
          setOffline(true)
          void readSignal(scope)
            .then((next) => {
              if (valid()) setSnapshot((old) => (older(old, next) ? old : next))
            })
            .catch((error) => {
              if (!valid()) return
              if (
                error instanceof WatchError &&
                [401, 403, 404].includes(error.status)
              )
                clear()
              setSnapshot(null)
              setReady(false)
            })
        }
      } catch {
        if (valid()) {
          setSnapshot(null)
          setError(t.error)
        }
      }
    }
    void connect()
    document.addEventListener("visibilitychange", connect)
    window.addEventListener("online", connect)
    function restore(event: PageTransitionEvent) {
      if (event.persisted) void connect()
    }
    window.addEventListener("pageshow", restore)
    window.addEventListener("pagehide", clear)
    return () => {
      disposed = true
      clear()
      document.removeEventListener("visibilitychange", connect)
      window.removeEventListener("online", connect)
      window.removeEventListener("pageshow", restore)
      window.removeEventListener("pagehide", clear)
    }
  }, [assetId, workspaceId, t.error])
  const primary = snapshot?.primary
  const selected = snapshot?.tasks.find((task) => task.id === primary?.task)
  const result = primary?.task ? null : snapshot?.assessment
  const path = result?.progress
  const entry = result?.entry
  const through =
    entry?.status === "AVAILABLE"
      ? Math.min(
          Date.parse(entry.until),
          Date.parse(entry.entryUntil),
          entry.lastObservation ? Date.parse(entry.lastObservation) + 10000 : 0
        )
      : null
  const entryStale = through !== null && through === staleEntry
  useEffect(() => {
    if (through === null) return
    const timer = setTimeout(
      () => setStaleEntry(through),
      Math.max(0, through - Date.now())
    )
    return () => clearTimeout(timer)
  }, [through])
  const date = (iso: string) =>
    formatDateTime(iso, { dateStyle: "short", timeStyle: "medium" })
  const terminal =
    entry &&
    ["INVALIDATE", "EXPIRE", "COMPLETE", "BLOCK_CONFIRM"].includes(entry.status)
  useEffect(() => {
    if (!result) return
    const left = Date.parse(result.until) - Date.now()
    const timer = setTimeout(() => setExpired(left <= 0), 0)
    const expiry = setTimeout(() => setExpired(true), Math.max(0, left))
    return () => {
      clearTimeout(timer)
      clearTimeout(expiry)
    }
  }, [result])
  const state = result?.reviewState ?? ""
  const waiting = ["PENDING", "READY", "CALLING", "DECIDED"].includes(state)
  const failed = ["STALE", "UNKNOWN", "CANCELLED", "BLOCKED"].includes(state)
  const unverified =
    waiting ||
    failed ||
    result?.interruption?.reviewedSince === false ||
    result?.gate.startsWith("BLOCKED") ||
    result?.gate === "INVALIDATED"
  const again = Boolean(result?.reviewed || failed)
  async function analyze() {
    if (!ready || pending) return
    setPending(true)
    try {
      const response = await fetch(
        url + (again ? "/ANALYZE_AGAIN" : "/INITIALIZE"),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workspaceId,
            assetId,
            viewer: viewer.current,
            requestId: crypto.randomUUID(),
          }),
        }
      )
      if (!response.ok) {
        setError(
          response.status === 409
            ? t.conflict
            : response.status === 403
              ? t.denied
              : t.error
        )
        return
      }
      setError("")
    } catch {
      setError(t.error)
    } finally {
      setPending(false)
    }
  }
  const guard = result?.gate
  const gateLabel =
    guard === "VERIFIED_AT_REVIEW"
      ? t.reviewVerified
      : guard?.includes("BUDGET")
        ? t.budget
        : guard?.includes("CALENDAR")
          ? t.calendarMissing
          : guard?.includes("NEWS_REVIEW") || guard?.includes("DELTA_REQUIRED")
            ? t.newsMissing
            : guard?.includes("WAIT_FULL_M5")
              ? t.waitFullBar
              : guard === "INVALIDATED"
                ? t.INVALIDATED
                : guard?.includes("RESTRICT") || guard?.includes("ACTUAL")
                  ? t.blockedReview
                  : guard === "UNVERIFIED"
                    ? t.waiting
                    : t.pendingSource
  if (primary?.task || primary?.visible === false) {
    return (
      <section className="max-h-[42%] shrink-0 space-y-2 overflow-auto border-b bg-card p-3 text-sm wrap-anywhere">
        <h2 className="font-medium">
          {primary.name ?? t.shared} · BTC/USDT Spot LAST · M15 / H1
        </h2>
        {offline && <p role="status">{t.disconnected}</p>}
        <p>
          {primary.direction} · {selected?.gap ?? selected?.status ?? t.waiting}
        </p>
        {selected && (
          <p>
            {selected.lower} – {selected.upper} · {date(selected.deadline)}
          </p>
        )}
        {primary.visible && selected?.analysis && (
          <>
            <p>
              {selected.analysis.stage} · {selected.analysis.gate}
            </p>
            <p>{selected.analysis.summary}</p>
            {selected.analysis.entry && (
              <p>{offline ? t.previousOnly : selected.analysis.entry}</p>
            )}
          </>
        )}
      </section>
    )
  }
  return (
    <section
      className="max-h-[42%] shrink-0 space-y-2 overflow-auto border-b bg-card p-3 text-sm wrap-anywhere"
      aria-label={t.shared}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-medium">{t.shared} · BTC/USDT Spot LAST · H1</h2>
        <Button
          size="sm"
          variant="outline"
          disabled={!ready || pending || offline || waiting}
          onClick={analyze}
        >
          {pending ? t.sync : again ? t.again : t.initialize}
        </Button>
      </div>
      {error && <p role="alert">{error}</p>}
      {offline && <p role="status">{t.disconnected}</p>}
      {waiting && <p role="status">{t.reviewBusy}</p>}
      {failed && <p role="status">{t.reviewFailed}</p>}
      {result?.interruption && (
        <div role="status" className="space-y-1 text-muted-foreground">
          <p>
            {t.interruptedPeriod} · {date(result.interruption.inactiveSince)} –{" "}
            {date(result.interruption.reopened)}
          </p>
          <p>
            {result.interruption.reviewedSince
              ? t.reviewedAfter
              : t.previousOnly}
          </p>
        </div>
      )}
      {(waiting || failed) && result?.reviewed && !result.interruption && (
        <p>{t.previousOnly}</p>
      )}
      {result?.thesis && <p>{result.thesis}</p>}
      {result?.reason && result.reason !== result.thesis && (
        <p>{result.reason}</p>
      )}
      {result?.reviewed && (
        <div className="flex flex-wrap gap-2">
          {Object.keys(result.scenarios).length === 0
            ? t.noScenario
            : Object.entries(result.scenarios).map(([side, status]) => (
                <span key={side} className="rounded-md border px-2 py-1">
                  {side} · {status === "WAIT" ? t.awaiting : t.confirmedAt}
                </span>
              ))}
          <span className="text-muted-foreground">
            {t.reviewed} ·{" "}
            {formatDateTime(result.reviewed, {
              dateStyle: "short",
              timeStyle: "medium",
            })}{" "}
            · v{result.version}
          </span>
        </div>
      )}
      {result && (
        <p className="text-muted-foreground">
          {expired
            ? t.dormant
            : t.deadline +
              " " +
              formatDateTime(result.until, {
                dateStyle: "short",
                timeStyle: "medium",
              })}{" "}
          · {gateLabel}
        </p>
      )}
      {path && !entry && (
        <div className="space-y-1 rounded-md border p-2">
          <p>{t.systemPlan}</p>
          <p>
            {path.gap === "EXPIRED"
              ? t.EXPIRED
              : path.gap
                ? t.pendingSource
                : path.status === "COMPLETED"
                  ? t.replayMatch
                  : path.status === "INVALIDATED"
                    ? t.INVALIDATED
                    : path.status === "EXPIRED"
                      ? t.EXPIRED
                      : path.level
                        ? t.retest
                        : t.breakout}
          </p>
          {path.level && (
            <p>
              {t.captured} {path.level} · ATR14 {path.atr} · {path.bars}/3
            </p>
          )}
          <p>
            {date(path.activation)} – {date(path.deadline)}
          </p>
        </div>
      )}
      {entry && (
        <div className="space-y-1 rounded-md border p-2">
          <p className="font-medium" role="status">
            {
              t.availability[
                !terminal && (unverified || offline || expired || entryStale)
                  ? "UNKNOWN"
                  : entry.status
              ]
            }{" "}
            · v{entry.revision}
          </p>
          <p>
            BUY · {entry.lower} – {entry.upper} · SL {entry.stop} · TP{" "}
            {entry.targets.join(" / ")}
          </p>
          <p>
            {t.confirmedAt} · {date(entry.confirmed)}
          </p>
          <p>
            {t.entryDeadline} · {date(entry.entryUntil)}
          </p>
          {entry.lastObservation && (
            <p>
              {t.lastChecked} · {date(entry.lastObservation)}
            </p>
          )}
        </div>
      )}
      {result?.evidence.length ? (
        <details
          onToggle={(event) => {
            if (
              !event.currentTarget.open ||
              !ready ||
              offline ||
              document.hidden
            )
              return
            const id = viewer.current
            void fetch(url + "/EVIDENCE", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                workspaceId,
                assetId,
                viewer: id,
                requestId: crypto.randomUUID(),
              }),
            })
              .then((response) => {
                if (!response.ok && id === viewer.current)
                  setError(response.status === 403 ? t.denied : t.error)
              })
              .catch(() => {
                if (id === viewer.current) setOffline(true)
              })
          }}
        >
          <summary className="cursor-pointer">{t.evidence}</summary>
          {result.evidence.join(" · ")}
          {result.cutoff && (
            <p>
              {t.captureTime} ·{" "}
              {formatDateTime(result.cutoff, {
                dateStyle: "short",
                timeStyle: "medium",
              })}
            </p>
          )}
          {result.capturedLast && result.tradeTime && (
            <p>
              LAST · {result.capturedLast} USDT ·{" "}
              {formatDateTime(result.tradeTime, {
                dateStyle: "short",
                timeStyle: "medium",
              })}
            </p>
          )}
          {!!result.assumptions?.length && (
            <p>
              {t.assumptionsUsed} · {result.assumptions.join(" · ")}
            </p>
          )}
        </details>
      ) : null}
      {snapshot?.manualSend && result?.reviewed && (
        <ManualNote
          snapshot={snapshot}
          workspaceId={workspaceId}
          assetId={assetId}
          inactive={
            entryStale || expired || offline || !ready || Boolean(unverified)
          }
        />
      )}
    </section>
  )
}

function ManualNote({
  snapshot,
  workspaceId,
  assetId,
  inactive,
}: {
  snapshot: SignalSnapshot
  workspaceId: number
  assetId: number
  inactive: boolean
}) {
  const { locale, dictionary } = useLocalization()
  const t = dictionary.marketCharts.watchAlerts
  const label = dictionary.marketCharts.signalEngine
  const latest = snapshot.assessment!
  const route = snapshot.target
  const [draft, setDraft] = useState<{
    source: typeof latest
    note: string
    destination: string
    requestId: string
  } | null>(null)
  const [history, setHistory] = useState(false)
  const [consent, setConsent] = useState(false)
  const [sending, setSending] = useState(false)
  const [message, setMessage] = useState("")
  function edit() {
    if (!route) return
    setDraft({
      source: latest,
      note: latest.reason ?? "",
      destination: route.destination,
      requestId: crypto.randomUUID(),
    })
    setHistory(false)
    setConsent(false)
    setMessage("")
  }
  const changed =
    draft?.source.version !== latest.version ||
    draft?.source.scope !== latest.scope
  const historical =
    changed ||
    inactive ||
    latest.gate.startsWith("BLOCKED") ||
    latest.gate === "INVALIDATED" ||
    (!!latest.entry &&
      ["UNKNOWN", "COMPLETE", "EXPIRE", "INVALIDATE", "BLOCK_CONFIRM"].includes(
        latest.entry.status
      ))
  async function submit() {
    if (!draft || !route || sending) return
    setSending(true)
    try {
      const response = await fetch("/api/signal-engine/v2/manual", {
        method: "POST",

        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          assetId,
          scope: draft.source.scope,
          version: draft.source.version,
          requestId: draft.requestId,
          destination: draft.destination,
          note: draft.note,
          language: locale,
          historical,
          confirmed: true,
          sharedOptIn: consent,
        }),
      })
      if (!response.ok && response.status < 500) {
        setMessage(response.status === 409 ? t.conflict : t.denied)
        return
      }
      const { status } = manualOutcome.parse(await response.json())
      setMessage(status === "UNKNOWN" ? label.sendUnknown : t[status])
      setDraft(null)
    } catch {
      setMessage(label.sendUnknown)
      setDraft(null)
    } finally {
      setSending(false)
    }
  }
  return (
    <div className="space-y-2">
      {message && <p role="status">{message}</p>}
      {!route ? (
        <p>{label.destinationUnavailable}</p>
      ) : !draft ? (
        <Button variant="outline" size="sm" onClick={edit}>
          {label.send}
        </Button>
      ) : (
        <>
          <label>
            {t.noteDraft} · v{draft.source.version} · {route.label}
            <Textarea
              maxLength={2000}
              disabled={sending}
              value={draft.note}
              onChange={(e) => setDraft({ ...draft, note: e.target.value })}
            />
          </label>
          {changed && (
            <div className="grid gap-2 sm:grid-cols-2">
              <p>
                v{draft.source.version} · {draft.source.reason}
              </p>
              <p>
                v{latest.version} · {latest.reason}
              </p>
            </div>
          )}
          {historical ? (
            <label className="flex gap-2">
              <input
                type="checkbox"
                checked={history}
                onChange={(e) => setHistory(e.target.checked)}
              />
              {t.sendHistory}
            </label>
          ) : (
            <p>{t.unconfirmed}</p>
          )}
          {route.type !== "PRIVATE" && (
            <label className="flex gap-2">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              {t.consent}
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={sending}
              onClick={() => setDraft(null)}
            >
              {t.back}
            </Button>
            {(changed || draft.destination !== route.destination) && (
              <Button
                size="sm"
                variant="outline"
                disabled={sending}
                onClick={edit}
                className="h-auto max-w-full wrap-anywhere whitespace-normal"
              >
                {t.useLatest}
              </Button>
            )}
            <Button
              size="sm"
              onClick={submit}
              disabled={
                sending ||
                !draft.note.trim() ||
                draft.destination !== route.destination ||
                (historical && !history) ||
                (route.type !== "PRIVATE" && !consent)
              }
            >
              {label.send}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
