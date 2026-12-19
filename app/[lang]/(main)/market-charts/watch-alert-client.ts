import {
  type Action,
  type Command,
  type Scope,
  list,
  task,
  impactResult,
  deleted,
} from "@/app/lib/watch-alerts"
import { signalSnapshot, signalV2 } from "@/app/lib/signal-engine/v2"

export class WatchError extends Error {
  constructor(readonly status: number) {
    super("Watch alert request failed")
  }
}

async function request(path: string, body?: object) {
  const response = await fetch(
    (signalV2 ? "/api/signal-engine/v2" : "/api/watch-alerts") + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" }
  )
  if (!response.ok) throw new WatchError(response.status)
  return (await response.json()) as unknown
}

export async function readAlerts({ workspaceId, assetId }: Scope) {
  if (signalV2) return (await readSignal({ workspaceId, assetId })).tasks
  return list.parse(
    await request(`?workspaceId=${workspaceId}&assetId=${assetId}`)
  )
}

export async function readSignal({ workspaceId, assetId }: Scope) {
  const response = await fetch(
    `/api/signal-engine/v2/snapshot?workspaceId=${workspaceId}&assetId=${assetId}`,
    { cache: "no-store" }
  )
  if (!response.ok) throw new WatchError(response.status)
  return signalSnapshot.parse(await response.json())
}

export async function alertCommand<
  A extends Exclude<Action, "drawing-impact" | "drawing-delete">,
>(action: A, body: Command<A>) {
  const result = task.parse(await request("/" + action, body))
  if (
    ("id" in body && result.id !== body.id) ||
    (action === "preview") !== (result.status === "PREVIEW") ||
    (action === "preview" && !("id" in body) && result.id !== body.requestId)
  )
    throw new WatchError(502)
  return result
}
export async function readImpact(body: Command<"drawing-impact">) {
  return impactResult.parse(await request("/drawing-impact", body))
}
export async function deleteDrawings(body: Command<"drawing-delete">) {
  return deleted.parse(await request("/drawing-delete", body))
}
