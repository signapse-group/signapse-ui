import { type NextRequest, NextResponse } from "next/server"
import { fetchAuthenticatedWithStatus } from "@/app/api/auth/action"
import {
  alertPath,
  denied,
} from "@/app/[lang]/(main)/market-charts/alerts/history/access"
import {
  cursorSchema,
  feedSchema,
  mutationSchema,
  summarySchema,
} from "@/app/[lang]/(main)/market-charts/alerts/history/feed"

const headers = { "Cache-Control": "private, no-store" }
function empty(status: number) {
  return new NextResponse(null, { status, headers })
}

async function notifications(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const workspaceId = Number(params.get("workspaceId"))
  const userId = Number(params.get("userId"))
  try {
    const path = await alertPath({ workspaceId, userId })
    if (!path) return empty(403)
    const url = path + "/notifications"
    const options = { cache: "no-store", signal: request.signal } as const
    if (request.method === "GET") {
      const after = params.get("after")
      if (
        after !== null &&
        (!/^\d+$/.test(after) || !cursorSchema.safeParse(Number(after)).success)
      )
        return empty(400)
      const response = await fetchAuthenticatedWithStatus<unknown>(
        url + (after === null ? "" : "?after=" + after),
        { ...options, method: "GET" }
      )
      if (response.status !== 200) return empty(502)
      const data = feedSchema.parse(response.data)
      if (
        data.events.some(
          (e) => e.workspaceId !== workspaceId || e.outcome !== "TRIGGERED"
        ) ||
        (after === null
          ? data.events.length > 0
          : data.cursor < Number(after) ||
            (data.events.length && data.cursor === Number(after)))
      )
        return empty(502)
      return NextResponse.json(data, { headers })
    }
    // Only same-origin JSON requests can acknowledge a displayed alert.
    if (
      request.headers.get("sec-fetch-site") !== "same-origin" ||
      request.headers.get("content-type") !== "application/json"
    )
      return empty(403)
    const parsed = mutationSchema.safeParse(
      await request.json().catch(() => null)
    )
    if (!parsed.success) return empty(400)
    const input = parsed.data
    const suffix =
      "through" in input
        ? "/missed?through=" + input.through
        : "eventId" in input
          ? "/" + input.eventId + "/received"
          : "/missed/" + input.summaryId + "/displayed"
    const response = await fetchAuthenticatedWithStatus<unknown>(
      url + suffix,
      { ...options, method: "POST" },
      [404]
    )
    if (response.status === 404) return empty("through" in input ? 403 : 404)
    if (response.status === 204) return empty(204)
    if ("through" in input && response.status === 200)
      return NextResponse.json(summarySchema.parse(response.data), { headers })
    return empty(502)
  } catch (error) {
    return empty(denied(error) ? 403 : 503)
  }
}
export { notifications as GET, notifications as POST }
