import { useEffect, useState } from "react"
import type { AlertDraft } from "./alert-form"
import { localInput, expiryRequest } from "./expiry"
import { encodeFrequency, encodeRule, type SavedAlert } from "./contract"
import type { AlertRow, Usage } from "./manager/model"

// A copy is a new alert. Do not inherit a revision, cooldown clock or live evidence.
export function cloneDraft<T extends AlertRow>(row: T) {
  const preset = {
    NEVER: "never",
    ONE_HOUR: "hour",
    ONE_DAY: "day",
    SEVEN_DAYS: "week",
    CUSTOM: "custom",
  } as const
  return {
    id: "new",
    mode: "create",
    assetId: row.assetId as T["assetId"],
    asset: row.asset,
    status: "active",
    rule: row.rule,
    name: row.name,
    automatic: false,
    frequency: row.frequency,
    cooldown: row.frequency === "once" ? "5m" : row.cooldown,
    telegram: row.telegram,
    expiry: {
      preset: row.expiration
        ? preset[row.expiration]
        : row.expiresAt
          ? "custom"
          : "never",
      local: row.expiresAt ? localInput(new Date(row.expiresAt)) : "",
    },
  } satisfies AlertDraft
}

export function editDraft(row: SavedAlert) {
  return {
    ...row,
    mode: "edit",
    cooldown: row.frequency === "once" ? "5m" : row.cooldown,
    automatic: false,
    expiry: row.expiresAt
      ? {
          preset: "custom",
          local: localInput(new Date(row.expiresAt)),
          original: row.expiresAt,
        }
      : { preset: "never", local: "" },
  } satisfies AlertDraft & { assetId: number }
}
export function updateRequest(
  draft: AlertDraft & { assetId: number },
  confirmDuplicate: boolean
) {
  return {
    name: draft.name.trim(),
    assetId: draft.assetId,
    telegram: draft.telegram,
    condition: encodeRule(draft.rule),
    ...encodeFrequency(draft),
    ...(confirmDuplicate ? { confirmDuplicate: true as const } : {}),
    // A previously stored instant must survive an unrelated edit, including
    // the seconds and milliseconds not displayed in datetime-local.
    ...(draft.expiry.original ||
    (!draft.expiresAt && draft.expiry.preset === "never")
      ? {}
      : expiryRequest(draft.expiry)),
  }
}

type Snapshot = { kind: "ready"; rows: SavedAlert[]; usage: Usage }
export function expireRows(snapshot: Snapshot, now: number) {
  let released = 0
  const rows = snapshot.rows.map((row) => {
    if (
      row.status === "expired" ||
      !row.expiresAt ||
      Date.parse(row.expiresAt) > now
    )
      return row
    if (row.status === "active") released++
    return {
      ...row,
      status: "expired" as const,
      waiting: false,
      movement: undefined,
      waitingReason: undefined,
    }
  })
  return {
    ...snapshot,
    rows,
    usage: {
      ...snapshot.usage,
      active: Math.max(0, snapshot.usage.active - released),
    },
  }
}

// Render the transition at the contract timestamp even between polls. The
// next server snapshot remains authoritative for usage and configuration.
export function useAlertClock(rows: SavedAlert[], editing: boolean) {
  const [now, setNow] = useState(() => Date.now())
  const next = rows.reduce((soonest, row) => {
    for (const at of [row.expiresAt, row.cooldownUntil]) {
      if (at && Date.parse(at) > now)
        soonest = Math.min(soonest, Date.parse(at))
    }
    return soonest
  }, Number.POSITIVE_INFINITY)
  useEffect(() => {
    function tick() {
      setNow(Date.now())
    }
    const wait = Math.min(next - Date.now(), editing ? 1000 : 60000)
    const timer = window.setTimeout(tick, Math.max(1, wait))
    document.addEventListener("visibilitychange", tick)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener("visibilitychange", tick)
    }
  }, [editing, next, now])
  return now
}
