"use client"

import { Button } from "@/components/ui/button"
import { Empty, EmptyTitle } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import type { AppLocale } from "@/app/lib/i18n/config"
import { formatMessage } from "@/app/lib/i18n/messages"
import { cn } from "@/lib/utils"
import { AlertSelect } from "../alert-select"
import { AlertItem } from "./alert-item"
import { managerCopy } from "./copy"
import {
  filterRows,
  type AlertRow,
  type ManagerAction,
  type ManagerFilter,
  type ManagerState,
  type Usage,
} from "./model"

export {
  filterRows,
  type AlertRow,
  type ManagerAction,
  type ManagerFilter,
  type ManagerState,
  type Usage,
} from "./model"

export function AlertUsage({
  usage,
  lang,
  onManage,
  disabled,
}: {
  lang: AppLocale
  usage: Usage
  onManage?: () => void
  disabled?: boolean
}) {
  const { active, limit, workspace } = usage
  const full = active >= limit
  const t = managerCopy[lang]
  return (
    <div className="space-y-1 text-xs wrap-anywhere">
      <div className="flex justify-between gap-1 text-muted-foreground">
        <span>
          {t.usage} · {workspace}
        </span>
        <strong
          className={cn(
            "shrink-0 tabular-nums",
            full ? "text-(color:--badge-warning-fg)" : "text-foreground"
          )}
        >
          {active} / {limit}
        </strong>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-muted">
        <div
          className={cn(
            "h-full rounded-full",
            full ? "bg-(--badge-warning-fg)" : "bg-(--badge-success-fg)"
          )}
          style={{
            width: (limit ? Math.min(100, (100 * active) / limit) : 100) + "%",
          }}
        />
      </div>
      {full && (
        <div className="flex flex-wrap items-center justify-between gap-x-1">
          <span className="text-(color:--badge-warning-fg)">
            {active === limit
              ? t.full
              : formatMessage(t.over, { count: active - limit })}
          </span>
          {onManage && (
            <Button
              variant="link"
              size="xs"
              className="h-auto min-h-6 px-0 whitespace-normal"
              disabled={disabled}
              onClick={onManage}
            >
              {t.manage}
            </Button>
          )}
          {active > limit && limit > 0 && (
            <p className="text-muted-foreground">
              {formatMessage(t.reduce, { count: limit - 1 })}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

interface ManagerProps {
  lang: AppLocale
  rows: AlertRow[]
  usage: Usage
  filter: ManagerFilter
  chartAsset: string
  chartAssetId?: number
  selectedId: string | null
  state: ManagerState
  onFilter: (filter: ManagerFilter) => void
  onFocus: (row: AlertRow | null) => void
  onAction?: (action: ManagerAction, row: AlertRow) => void
  onRetry: () => void
}

export function AlertManager({
  lang,
  rows,
  usage,
  filter,
  chartAsset,
  chartAssetId,
  selectedId,
  state,
  onFilter,
  onFocus,
  onAction,
  onRetry,
}: ManagerProps) {
  const t = managerCopy[lang]
  if (state === "loading")
    return (
      <div role="status" className="space-y-3 overflow-auto p-4">
        <span className="sr-only">{t.loading}</span>
        <Skeleton className="h-10" />
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-32" />
        ))}
      </div>
    )
  if (state !== "ready")
    return (
      <Empty role="alert" className="overflow-auto">
        <EmptyTitle>
          {state === "unavailable" ? t.offline : t[state]}
        </EmptyTitle>
        {state !== "permission" && (
          <Button variant="outline" size="sm" onClick={onRetry}>
            {t.retry}
          </Button>
        )}
      </Empty>
    )
  const key = (asset: string, id?: number) =>
    id === undefined ? asset : String(id)
  const assets = new Map<string, Pick<ManagerFilter, "asset" | "assetId">>()
  for (const { asset, assetId } of [
    { asset: chartAsset, assetId: chartAssetId },
    ...rows,
    filter,
  ]) {
    if (asset && asset !== "all")
      assets.set(key(asset, assetId), { asset, assetId })
  }
  const statuses = ["all", "active", "paused", "completed", "expired"] as const
  const visible = filterRows(rows, filter)
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="max-h-[55%] shrink-0 space-y-2.5 overflow-y-auto px-3 py-2 md:space-y-4 md:px-3.5 md:pt-3.5 md:pb-2.5">
        <AlertUsage
          lang={lang}
          usage={usage}
          onManage={() => onFilter({ asset: "all", status: "active" })}
        />
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(7rem,37%)] gap-2">
          <AlertSelect
            value={key(filter.asset, filter.assetId)}
            label={t.asset}
            options={[
              { value: "all", label: t.allAssets },
              ...Array.from(assets, ([value, { asset }]) => ({
                value,
                label:
                  value === key(chartAsset, chartAssetId)
                    ? asset + " · " + t.chart
                    : asset,
              })),
            ]}
            onChange={(value) =>
              onFilter({
                status: filter.status,
                ...(assets.get(value) ?? { asset: "all" }),
              })
            }
          />
          <AlertSelect
            value={filter.status}
            label={t.status}
            options={statuses.map((value) => ({ value, label: t[value] }))}
            onChange={(value) => {
              const status = statuses.find((key) => key === value)
              if (status) onFilter({ ...filter, status })
            }}
          />
        </div>
        {key(filter.asset, filter.assetId) !==
          key(chartAsset, chartAssetId) && (
          <p className="text-xs text-muted-foreground">{t.hint}</p>
        )}
      </div>
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        onClick={(event) => {
          if (event.target === event.currentTarget) onFocus(null)
        }}
      >
        {visible.length ? (
          <ul>
            {visible.map((row) => (
              <AlertItem
                key={row.id}
                row={row}
                lang={lang}
                selected={selectedId === row.id}
                onFocus={onFocus}
                onAction={onAction}
              />
            ))}
          </ul>
        ) : (
          <Empty role="status">
            <EmptyTitle>{rows.length ? t.filtered : t.empty}</EmptyTitle>
            {rows.length > 0 && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onFilter({ asset: "all", status: "all" })}
              >
                {t.reset}
              </Button>
            )}
          </Empty>
        )}
      </div>
      <div
        role="status"
        className="flex shrink-0 items-center gap-2 border-t px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] text-xs wrap-anywhere text-muted-foreground"
      >
        <span className="size-1.5 shrink-0 rounded-full bg-(--badge-success-fg)" />
        {t.chart} · {chartAsset} ·{" "}
        {formatMessage(t.shown, { count: visible.length })}
      </div>
    </div>
  )
}
