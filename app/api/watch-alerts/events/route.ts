import { NextRequest } from "next/server"
import { watchFixtureEnabled } from "../fixture"

export async function GET(request: NextRequest) {
  if (!watchFixtureEnabled()) return new Response(null, { status: 404 })
  const query = request.nextUrl.searchParams
  if (
    query.getAll("workspaceId").join() !== "1" ||
    query.getAll("assetId").join() !== "2"
  )
    return new Response(null, { status: 400 })
  const response = await fetch(
    `${process.env.API_BASE_URL}/watch-alerts/events?workspaceId=1&assetId=2`,
    {
      headers: {
        Accept: "text/event-stream",
        "X-Watch-Fixture": process.env.WATCH_FIXTURE_TOKEN!,
      },
      cache: "no-store",
      redirect: "error",
      signal: request.signal,
    }
  )
  if (
    !response.ok ||
    !response.headers.get("content-type")?.startsWith("text/event-stream")
  )
    return new Response(null, { status: response.status === 403 ? 403 : 502 })
  return new Response(response.body, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  })
}
