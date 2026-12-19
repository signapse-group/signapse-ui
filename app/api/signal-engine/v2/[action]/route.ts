import { NextRequest } from "next/server"
import { getBackendAuthHeaders } from "@/app/api/auth/action"
import {
  signalV2,
  manualNote,
  reviewPolicy,
  manualOutcome,
  sessionAction,
  signalScope,
  signalSnapshot,
} from "@/app/lib/signal-engine/v2"
import {
  operations,
  responseFor,
  scope,
  type Action,
} from "@/app/lib/watch-alerts"

type Context = { params: Promise<{ action: string }> }

async function forward(request: NextRequest, path: string, body?: unknown) {
  const events = path.startsWith("events?")
  const headers = await getBackendAuthHeaders()
  const response = await fetch(
    `${process.env.API_BASE_URL}/signal-engine/v2/${path}`,
    {
      method: body ? "POST" : "GET",
      headers: {
        ...headers,
        Accept: events ? "text/event-stream" : "application/json",
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      redirect: "error",
      signal: request.signal,
    }
  )
  if (!response.ok)
    return new Response(null, {
      status: [400, 401, 403, 409].includes(response.status)
        ? response.status
        : 502,
    })
  if (events) {
    if (!response.headers.get("content-type")?.startsWith("text/event-stream"))
      return new Response(null, { status: 502 })
    return new Response(response.body, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-store, no-transform",
        "X-Accel-Buffering": "no",
      },
    })
  }
  const operation = path.split("/").at(-1)!
  const schema =
    operation === "policy"
      ? reviewPolicy
      : operation === "manual"
        ? manualOutcome
        : Object.hasOwn(operations, operation)
          ? responseFor(operation as Action)
          : signalSnapshot
  const result = schema.safeParse(await response.json().catch(() => null))
  return result.success
    ? Response.json(result.data, { headers: { "Cache-Control": "no-store" } })
    : new Response(null, { status: 502 })
}

export async function GET(request: NextRequest, { params }: Context) {
  const { action } = await params
  if (
    signalV2 &&
    action === "policy" &&
    request.nextUrl.searchParams.size === 0
  )
    return forward(request, "policy")
  if (!signalV2 || !["snapshot", "events"].includes(action))
    return new Response(null, { status: 404 })
  const q = request.nextUrl.searchParams
  const parsed = scope.safeParse({
    workspaceId: Number(q.get("workspaceId")),
    assetId: Number(q.get("assetId")),
  })
  if (q.size !== 2 || !parsed.success)
    return new Response(null, { status: 400 })
  const { workspaceId, assetId } = parsed.data
  return forward(
    request,
    `${action}?workspaceId=${workspaceId}&assetId=${assetId}`
  )
}

export async function POST(request: NextRequest, { params }: Context) {
  if (!signalV2) return new Response(null, { status: 404 })
  if (
    request.headers.get("origin") !==
      `${request.nextUrl.protocol}//${request.headers.get("host")}` ||
    request.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return new Response(null, { status: 403 })
  const { action } = await params
  if (action === "policy") {
    const input = reviewPolicy.safeParse(await request.json().catch(() => null))
    if (!input.success) return new Response(null, { status: 400 })
    return forward(request, "policy", input.data)
  }
  if (action === "manual") {
    const input = manualNote.safeParse(await request.json().catch(() => null))
    if (!input.success) return new Response(null, { status: 400 })
    return forward(request, "manual", input.data)
  }
  const session = sessionAction.safeParse(action)
  if (!session.success && !Object.hasOwn(operations, action))
    return new Response(null, { status: 404 })
  const schema = session.success ? signalScope : operations[action as Action]
  const body = schema.safeParse(await request.json().catch(() => null))
  if (
    !body.success ||
    ((action === "create" || action === "rebind") &&
      (!("sourceGeneration" in body.data) || !body.data.sourceGeneration)) ||
    ("destination" in body.data && body.data.destination === "fixture-private")
  )
    return new Response(null, { status: 400 })
  const prefix = session.success
    ? "sessions/"
    : action.startsWith("drawing-")
      ? ""
      : "tasks/"
  return forward(request, prefix + action, body.data)
}
