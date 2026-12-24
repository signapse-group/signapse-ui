import type { Rule } from "../conditions"

export interface AlertRow {
  id: string
  name: string
  waiting?: boolean
  waitingReason?: string
  missingAt?: string
  automatic?: boolean
  version?: number
  asset: string
  source: string
  rule: Rule
  status: "active" | "paused" | "expired" | "completed"
  frequency: "once" | "every"
  cooldown: "off" | "1m" | "5m" | "15m" | "1h"
  telegram: boolean
  expiresAt?: string
  timeZone?: string
  cooldownUntil?: string
  inWatchlist?: boolean
  completedWhileEditing?: boolean
  movement?: {
    reference: number | null
    latest: number | null
    referenceTime: string
    latestTime: string
    matched?: boolean | null
  }
}

export type ManagerFilter = {
  asset: string
  status: "all" | AlertRow["status"]
}
export type ManagerAction =
  "edit" | "pause" | "resume" | "reactivate" | "renew" | "delete" | "dismiss"
export type ManagerState =
  "ready" | "loading" | "error" | "unavailable" | "permission"
export type Usage = { workspace: string; active: number; limit: number }

export function filterRows(rows: AlertRow[], filter: ManagerFilter) {
  return rows.filter(
    (row) =>
      (filter.asset === "all" || row.asset === filter.asset) &&
      (filter.status === "all" || row.status === filter.status)
  )
}
