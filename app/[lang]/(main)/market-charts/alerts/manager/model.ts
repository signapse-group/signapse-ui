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
  assetId?: number
  source?: string
  rule: Rule
  status: "active" | "paused" | "expired" | "completed"
  frequency: "once" | "every"
  cooldown: "off" | "1m" | "5m" | "15m" | "1h"
  telegram: boolean
  expiresAt?: string
  expiration?: "NEVER" | "ONE_HOUR" | "ONE_DAY" | "SEVEN_DAYS" | "CUSTOM"
  timeZone?: string
  cooldownUntil?: string
  inWatchlist?: boolean
  completedWhileEditing?: boolean
  movement?: {
    reference: number | null
    latest: number | null
    referenceTime: string
    latestTime: string
  }
}

export type ManagerFilter = {
  asset: string
  assetId?: number
  status: "all" | AlertRow["status"]
}
export type ManagerAction =
  | "clone"
  | "edit"
  | "pause"
  | "resume"
  | "reactivate"
  | "renew"
  | "delete"
  | "dismiss"
export type ManagerState =
  "ready" | "loading" | "error" | "unavailable" | "permission"
export type Usage = { workspace: string; active: number; limit: number }

export function filterRows(rows: AlertRow[], filter: ManagerFilter) {
  return rows.filter(
    (row) =>
      (filter.asset === "all" ||
        (filter.assetId === undefined
          ? row.asset === filter.asset
          : row.assetId === filter.assetId)) &&
      (filter.status === "all" || row.status === filter.status)
  )
}
