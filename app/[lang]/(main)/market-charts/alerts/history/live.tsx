"use client"
import { useEffect, useState } from "react"
import type { AppLocale } from "@/app/lib/i18n/config"
import { useBrowserTimeZone } from "@/app/lib/i18n/browser-time-zone"
import { AlertHistory } from "./history"
import { readHistory } from "./action"
import { pageSize, type Owner, type HistoryQuery } from "./contract"
import type { HistoryTarget } from "./model"
import { toEvent } from "./snapshot"
import { useDelivery, deliveryDetails } from "./delivery"
import { usePriceRoute } from "../../../telegram/use-price-route"

export type HistoryRequest = { target?: HistoryTarget }

type Props = Owner & {
  lang: AppLocale
  workspace: string
  target?: HistoryTarget
  chartAsset?: string
  chartId?: number
  assets?: readonly { assetId: number; asset: string }[]
  onDenied?: () => void
}

type Read = Awaited<ReturnType<typeof readHistory>>
type Filter = {
  asset: string
  status: string
  page: number
  ids?: readonly string[]
  detail?: string
}

export function LiveHistory(props: Props) {
  return (
    <ScopedHistory
      key={JSON.stringify([
        props.userId,
        props.workspaceId,
        props.target,
        props.target ? undefined : props.chartId,
      ])}
      {...props}
    />
  )
}
function ScopedHistory({
  lang,
  workspace,
  workspaceId,
  userId,
  target,
  chartId,
  chartAsset,
  assets,
  onDenied,
}: Props) {
  const [filter, setFilter] = useState<Filter>({
    asset: target || !chartId ? "all" : "chart",
    status: "triggered",
    page: 0,
    ids: target?.eventIds,
    detail: target?.eventId,
  })
  const [result, setResult] = useState<Read>()
  const zone = useBrowserTimeZone()
  const [expanded, setExpanded] = useState(target?.eventId)
  const selectedEvent =
    result?.kind === "ready"
      ? result.records.find((e) => e.eventId === expanded)
      : undefined
  const delivery = useDelivery(
    { userId, workspaceId },
    selectedEvent && selectedEvent.telegramStatus !== "OFF"
      ? expanded
      : undefined
  )
  const { result: route } = usePriceRoute({ userId, workspaceId })
  const [known, setKnown] = useState(new Map<number, string>())
  const { asset, status, page, ids, detail } = filter
  const selected =
    asset === "chart" ? chartId : asset === "all" ? undefined : Number(asset)
  const denied =
    result?.kind === "permission" || delivery.response?.kind === "permission"
  useEffect(() => {
    if (denied) onDenied?.()
  }, [denied, onDenied])
  useEffect(() => {
    let live = true
    let pending = false
    const start = page * pageSize
    const query: HistoryQuery = {
      page: ids ? 0 : page,
      outcome:
        status === "triggered"
          ? "TRIGGERED"
          : status === "suppressed"
            ? "SUPPRESSED"
            : "ALL",
      assetId: selected,
      eventIds: ids?.slice(start, start + pageSize),
      eventId: detail,
    }
    async function refresh() {
      if (pending || !live) return
      pending = true
      let next: Read
      try {
        next = await readHistory({ userId, workspaceId }, query)
      } catch {
        next = { kind: "error" }
      }
      pending = false
      if (!live) return
      setResult(next)
      if (next.kind === "permission") {
        live = false
        setKnown(new Map())
      } else if (next.kind === "ready") {
        const rows = next.records
        setKnown(
          (prev) =>
            new Map([
              ...prev,
              ...rows.map((e) => [e.assetId, e.symbol] as const),
            ])
        )
      }
    }
    void refresh()
    const timer = window.setInterval(refresh, 10000)
    window.addEventListener("online", refresh)
    window.addEventListener("alert-history-refresh", refresh)
    return () => {
      live = false
      window.clearInterval(timer)
      window.removeEventListener("online", refresh)
      window.removeEventListener("alert-history-refresh", refresh)
    }
  }, [workspaceId, userId, filter, selected, status, ids, page, detail])
  const available = new Map(denied ? undefined : known)
  if (!denied)
    for (const item of assets ?? []) available.set(item.assetId, item.asset)
  const options = Array.from(available, ([id, label]) => ({
    value: String(id),
    label,
  }))
  function change(
    asset: string,
    status: string,
    page: number,
    clearScope = false
  ) {
    setResult(undefined)
    setExpanded(undefined)
    setFilter({ asset, status, page, ids: clearScope ? undefined : ids })
  }
  return (
    <AlertHistory
      route={
        !denied && route?.kind === "ready"
          ? {
              enabled: route.setting.enabled,
              destination: route.setting.destination?.displayLabel ?? "—",
            }
          : undefined
      }
      lang={lang}
      workspace={workspace}
      chartAsset={chartAsset ?? ""}
      target={target}
      events={
        !denied && result?.kind === "ready"
          ? result.records
              .filter(
                (e) =>
                  delivery.response?.kind !== "unavailable" ||
                  e.eventId !== expanded
              )
              .map((e) => {
                const event = toEvent(e, workspace, lang, zone)
                const status = delivery.response
                if (
                  status?.kind !== "ready" ||
                  status.record.eventId !== event.id
                )
                  return event
                return {
                  ...event,
                  telegram: deliveryDetails(
                    status.record,
                    e.processedAt,
                    lang,
                    delivery.now,
                    zone
                  ),
                }
              })
          : []
      }
      state={
        denied
          ? "error"
          : !result
            ? "loading"
            : result.kind === "ready"
              ? "ready"
              : "error"
      }
      remote={{
        expand: setExpanded,
        deliveryError:
          delivery.response?.kind === "error" ? delivery.retry : undefined,
        page,
        asset,
        status,
        assets: options,
        denied,
        change,
        more: ids
          ? (page + 1) * pageSize < ids.length
          : result?.kind === "ready" && result.more,
      }}
      onRetry={() => {
        setResult(undefined)
        delivery.retry()
        setFilter({ ...filter })
      }}
    />
  )
}
