import { NextRequest } from "next/server"
import { watchFixtureEnabled } from "../fixture"
import { analysis, scope } from "@/app/lib/watch-alerts"
import { fetchAuthenticated } from "@/app/api/auth/action"

export async function POST(request: NextRequest) {
  if (!watchFixtureEnabled()) return new Response(null, { status: 404 })
  if (
    request.headers.get("origin") !==
      `${request.nextUrl.protocol}//${request.headers.get("host")}` ||
    request.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return new Response(null, { status: 403 })
  const input = scope.safeParse(await request.json().catch(() => null))
  if (
    !input.success ||
    input.data.workspaceId !== 1 ||
    input.data.assetId !== 2
  )
    return new Response(null, { status: 400 })
  try {
    const result = await fetchAuthenticated<unknown>("/watch-alerts/primary", {
      method: "POST",
      headers: { "X-Watch-Fixture": process.env.WATCH_FIXTURE_TOKEN! },
      body: JSON.stringify(input.data),
      redirect: "error",
      signal: request.signal,
    })
    return Response.json(analysis.parse(result), {
      headers: { "Cache-Control": "no-store" },
    })
  } catch {
    return new Response(null, { status: 502 })
  }
}
