import { NextRequest } from "next/server"
import { getBackendAuthHeaders } from "@/app/api/auth/action"
import { signalV2 } from "@/app/lib/signal-engine/v2"
import { reads, writes } from "@/app/lib/signal-engine/builder"
import { scope } from "@/app/lib/watch-alerts"

async function handle(
  request: NextRequest,
  { params }: { params: Promise<{ action: string }> }
) {
  const { action } = await params
  const get = request.method === "GET"
  if (!signalV2 || !Object.hasOwn(get ? reads : writes, action))
    return new Response(null, { status: 404 })
  const q = request.nextUrl.searchParams
  const pair = writes[action as keyof typeof writes]
  const parsed = get
    ? scope.safeParse({
        workspaceId: Number(q.get("workspaceId")),
        assetId: Number(q.get("assetId")),
      })
    : pair[0].safeParse(await request.json().catch(() => null))
  if (!parsed.success || q.size !== (get ? 2 : 0))
    return new Response(null, { status: 400 })
  const { workspaceId, assetId } = parsed.data
  const url =
    process.env.API_BASE_URL +
    "/signal-engine/v2/" +
    action +
    (get ? "?workspaceId=" + workspaceId + "&assetId=" + assetId : "")
  const response = await fetch(url, {
    method: request.method,
    headers: {
      ...(await getBackendAuthHeaders()),
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: get ? undefined : JSON.stringify(parsed.data),
    cache: "no-store",
    redirect: "error",
    signal: request.signal,
  })
  if (!response.ok)
    return new Response(null, {
      status: [400, 401, 403, 409].includes(response.status)
        ? response.status
        : 502,
    })
  const checked = (
    get ? reads[action as keyof typeof reads] : pair[1]
  ).safeParse(await response.json().catch(() => null))
  return checked.success
    ? Response.json(checked.data, { headers: { "Cache-Control": "no-store" } })
    : new Response(null, { status: 502 })
}
export { handle as GET, handle as POST }
