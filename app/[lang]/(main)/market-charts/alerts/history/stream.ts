import type { HistoryRecord, Owner } from "./contract"
import { feedSchema, summarySchema, type Summary, type Mutation } from "./feed"

type Listener = {
  ready: () => void
  events: (records: HistoryRecord[]) => void
  missed: (summary: Summary) => void
  error: () => void
  denied: () => void
  unavailable: (id: string) => void
  inactive: () => void
}

export function subscribe(owner: Owner, listener: Listener) {
  const url =
    "/api/alert-notifications?workspaceId=" +
    owner.workspaceId +
    "&userId=" +
    owner.userId
  const session = new AbortController()
  const channel =
    typeof BroadcastChannel === "undefined"
      ? null
      : new BroadcastChannel("alerts-" + owner.userId + "-" + owner.workspaceId)
  const refresh = () => window.dispatchEvent(new Event("alert-history-refresh"))
  const seen = new Set<string>()
  const pending = new Set<string>()
  function remember(ids: string[]) {
    for (const id of ids) seen.add(id)
    while (seen.size > 500) seen.delete(seen.values().next().value!)
  }
  if (channel)
    channel.onmessage = ({ data }) => {
      if (Array.isArray(data) && data.every((id) => typeof id === "string"))
        remember(data)
      refresh()
    }
  let active: AbortController | undefined
  let timer: number | undefined
  let retryClaim: number | undefined
  const visible = () =>
    !document.hidden && document.hasFocus() && navigator.onLine
  function deactivate() {
    active?.abort()
    active = undefined
    window.clearTimeout(timer)
    window.clearTimeout(retryClaim)
  }
  function stop() {
    deactivate()
    channel?.close()
    session.abort()
    window.removeEventListener("focus", resume)
    window.removeEventListener("blur", pause)
    window.removeEventListener("online", resume)
    window.removeEventListener("offline", pause)
    document.removeEventListener("visibilitychange", resume)
  }
  function pause() {
    deactivate()
    listener.inactive()
  }
  async function request(signal: AbortSignal, after?: number, body?: Mutation) {
    const response = await fetch(
      url + (after === undefined ? "" : "&after=" + after),
      {
        cache: "no-store",
        signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
        ...(body
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            }
          : {}),
      }
    )
    if (signal.aborted) throw new Error()
    if (response.status === 404 && body && !("through" in body)) {
      listener.unavailable("eventId" in body ? body.eventId : body.summaryId)
      return null
    }
    if ([401, 403, 404].includes(response.status)) {
      stop()
      listener.denied()
    }
    if (!response.ok) throw new Error()
    return response.status === 204 ? null : response.json()
  }
  async function claim(signal: AbortSignal, through: number) {
    try {
      const data = await request(signal, undefined, { through })
      if (signal.aborted || !visible() || !data) return
      const summary = summarySchema.parse(data)
      if (Date.parse(summary.reservedUntil) <= Date.now()) throw new Error()
      if (summary.eventIds.every((id) => seen.has(id))) return
      listener.missed(summary)
    } catch {
      if (signal.aborted) return
      listener.error()
      retryClaim = window.setTimeout(() => void claim(signal, through), 30000)
    }
  }
  async function poll(signal: AbortSignal, after?: number) {
    let cursor = after
    let delay = 500
    const start = performance.now()
    try {
      const response = await request(signal, after)
      if (signal.aborted) return
      if (!visible()) {
        pause()
        return
      }
      const data = feedSchema.parse(response)
      if (
        data.events.some(
          (e) =>
            e.workspaceId !== owner.workspaceId || e.outcome !== "TRIGGERED"
        )
      )
        throw new Error()
      cursor = data.cursor
      listener.ready()
      if (after === undefined) void claim(signal, data.cursor)
      else if (data.events.length) {
        const fresh = [
          ...new Map(
            data.events
              .filter((e) => !seen.has(e.eventId))
              .map((e) => [e.eventId, e])
          ).values(),
        ]
        if (fresh.length) listener.events(fresh)
        refresh()
      }
      delay =
        data.events.length === 50
          ? 0
          : Math.max(0, 500 - (performance.now() - start))
    } catch {
      if (signal.aborted) return
      listener.error()
      delay = 2000
    }
    if (!signal.aborted)
      timer = window.setTimeout(() => void poll(signal, cursor), delay)
  }
  function resume() {
    if (!visible()) {
      pause()
      return
    }
    if (active || session.signal.aborted) return
    active = new AbortController()
    void poll(active.signal)
  }
  window.addEventListener("focus", resume)
  window.addEventListener("blur", pause)
  window.addEventListener("online", resume)
  window.addEventListener("offline", pause)
  document.addEventListener("visibilitychange", resume)
  resume()

  // Called from the commit effect, never from the poll that scheduled rendering.
  function displayed(
    body: { eventId: string } | { summaryId: string },
    ids: string[]
  ) {
    if (!visible() || session.signal.aborted) return
    const key = "eventId" in body ? body.eventId : body.summaryId
    if (pending.has(key)) return
    pending.add(key)
    remember(ids)
    channel?.postMessage(ids)
    async function acknowledge() {
      if (session.signal.aborted) return
      try {
        await request(session.signal, undefined, body)
        if (!session.signal.aborted) {
          pending.delete(key)
          refresh()
        }
      } catch {
        if (session.signal.aborted) return
        listener.error()
        window.setTimeout(() => void acknowledge(), 1500)
      }
    }
    void acknowledge()
  }
  return { stop, displayed }
}
