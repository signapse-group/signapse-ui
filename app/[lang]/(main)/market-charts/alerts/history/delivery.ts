import { useEffect, useState } from "react"
import type { AppLocale } from "@/app/lib/i18n/config"
import { formatNumber } from "@/app/lib/i18n/format"
import { readDelivery } from "./action"
import type { Owner, DeliveryRecord } from "./contract"
import { historyCopy, type Delivery } from "./model"
import { eventTime, telegram } from "./snapshot"

export function deliveryDetails(
  record: DeliveryRecord,
  processedAt: string,
  lang: AppLocale,
  now: number,
  zone = "UTC"
): Delivery {
  const d = historyCopy[lang]
  const first = record.attempts[0]
  const duration = (start: string, end: string) =>
    Date.parse(end) - Date.parse(start)
  const ms = (n: number) => formatNumber(n, lang) + " ms"
  return {
    status: telegram[record.status],
    reason: record.cancellationReason
      ? d[record.cancellationReason]
      : undefined,
    queued: first ? ms(duration(processedAt, first.startedAt)) : undefined,
    attempts: record.attempts.map((a) => ({
      timestamp: eventTime(a.startedAt, lang, zone),
      duration: ms(duration(a.startedAt, a.finishedAt)),
      elapsedSeconds: duration(first.startedAt, a.startedAt) / 1000,
      error: a.error ? d[a.error] : undefined,
    })),
    intervals: record.attempts.flatMap((a) =>
      a.retryAt ? [Math.ceil(duration(a.finishedAt, a.retryAt) / 1000)] : []
    ),
    nextWaitSeconds: record.nextAttemptAt
      ? Math.max(0, Math.ceil((Date.parse(record.nextAttemptAt) - now) / 1000))
      : undefined,
  }
}

type Read = Awaited<ReturnType<typeof readDelivery>>
export function useDelivery({ userId, workspaceId }: Owner, eventId?: string) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ id: string; response: Read }>()
  const [now, setNow] = useState(() => Date.now())
  const response = result?.id === eventId ? result?.response : undefined
  useEffect(() => {
    if (!eventId) return
    const id = eventId
    let live = true,
      timer: number | undefined
    async function refresh() {
      const next = await readDelivery({ workspaceId, userId }, id).catch(
        () => ({ kind: "error" }) as const
      )
      if (!live) return
      setNow(Date.now())
      setResult({ id, response: next })
      if (next.kind === "unavailable") {
        window.dispatchEvent(new Event("alert-history-refresh"))
        return
      }
      if (
        next.kind !== "ready" ||
        !["PENDING", "RETRYING"].includes(next.record.status)
      )
        return
      const due = next.record.nextAttemptAt
        ? Date.parse(next.record.nextAttemptAt) - Date.now()
        : 1000
      timer = window.setTimeout(refresh, Math.min(3000, Math.max(1000, due)))
    }
    void refresh()
    return () => {
      live = false
      window.clearTimeout(timer)
    }
  }, [userId, workspaceId, eventId, attempt])
  const running =
    response?.kind === "ready" && response.record.status === "RETRYING"
  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [running])
  function retry() {
    setResult(undefined)
    setAttempt((n) => n + 1)
  }
  return { response, now, retry }
}
