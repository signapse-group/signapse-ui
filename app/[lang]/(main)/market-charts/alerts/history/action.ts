"use server"
import { z } from "zod"
import { fetchAuthenticatedWithStatus } from "@/app/api/auth/action"
import { buildPageParams } from "@/app/lib/utils"
import type { PageQuery } from "@/app/lib/definitions"
import { alertPath, denied } from "./access"
import {
  eventSchema,
  deliverySchema,
  pageSize,
  querySchema,
  type HistoryQuery,
  type Owner,
} from "./contract"

export async function readDelivery(owner: Owner, id: string) {
  try {
    const base = await alertPath(owner)
    if (!base) return { kind: "permission" } as const
    const eventId = z.uuid().parse(id)
    const { data, status } = await fetchAuthenticatedWithStatus<unknown>(
      base + "/history/" + eventId + "/telegram",
      { method: "GET", cache: "no-store" },
      [404]
    )
    if (status === 404) return { kind: "unavailable" } as const
    if (status !== 200) return { kind: "error" } as const
    const record = deliverySchema.parse(data)
    if (record.eventId !== eventId) return { kind: "permission" } as const
    return { kind: "ready", record } as const
  } catch (error) {
    return { kind: denied(error) ? "permission" : "error" } as const
  }
}

export async function readHistory(owner: Owner, input: HistoryQuery) {
  try {
    const base = await alertPath(owner)
    if (!base) return { kind: "permission" } as const
    const { page, outcome, assetId, eventIds, eventId } =
      querySchema.parse(input)
    const paging: PageQuery = { page, size: pageSize, sort: [] }
    const params = buildPageParams(paging)
    params.set("outcome", outcome)
    if (assetId) params.set("assetId", String(assetId))
    for (const id of new Set(eventIds)) params.append("eventIds", id)
    const url = base + "/history"
    const options = { method: "GET", cache: "no-store" } as const
    const [list, detail] = await Promise.allSettled([
      fetchAuthenticatedWithStatus<unknown>(url + "?" + params, options),
      eventId
        ? fetchAuthenticatedWithStatus<unknown>(
            url + "/" + eventId,
            options,
            [404]
          )
        : undefined,
    ])
    if ([list, detail].some((r) => r.status === "rejected" && denied(r.reason)))
      return { kind: "permission" } as const
    if (
      list.status === "rejected" ||
      list.value.status !== 200 ||
      detail.status === "rejected"
    )
      return { kind: "error" } as const
    const records = eventSchema.array().max(pageSize).parse(list.value.data)
    if (
      records.some(
        (e) =>
          e.workspaceId !== owner.workspaceId ||
          (assetId && e.assetId !== assetId) ||
          (eventIds && !eventIds.includes(e.eventId)) ||
          (outcome !== "ALL" && e.outcome !== outcome)
      )
    )
      return { kind: "permission" } as const
    const more = records.length === pageSize
    if (eventId) {
      // The direct lookup is authoritative even when a concurrent list read still contains an expired ID.
      const index = records.findIndex((e) => e.eventId === eventId)
      if (index !== -1) records.splice(index, 1)
      if (detail.value?.status === 200) {
        const event = eventSchema.parse(detail.value.data)
        if (
          event.eventId !== eventId ||
          event.outcome !== "TRIGGERED" ||
          event.workspaceId !== owner.workspaceId
        )
          return { kind: "permission" } as const
        records.splice(index < 0 ? 0 : index, 0, event)
      } else if (detail.value?.status !== 404) return { kind: "error" } as const
    }
    return { kind: "ready", records, more } as const
  } catch (error) {
    return { kind: denied(error) ? "permission" : "error" } as const
  }
}
