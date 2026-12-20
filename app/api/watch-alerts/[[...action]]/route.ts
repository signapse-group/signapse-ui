import { NextRequest, NextResponse } from "next/server"
import { fetchAuthenticated } from "@/app/api/auth/action"
import {
  list,
  fixtureMarket,
  operations,
  responseFor,
  scope,
  type Action,
  type Impact,
  type Task,
} from "@/app/lib/watch-alerts"
import { watchFixtureEnabled } from "../fixture"

type Context = { params: Promise<{ action?: string[] }> }
const headers = { "Cache-Control": "no-store" }
function fail(status: number) {
  return new NextResponse(null, { status, headers })
}

async function handle(request: NextRequest, { params }: Context) {
  if (!watchFixtureEnabled()) return fail(404)
  const { action = [] } = await params
  const read = request.method === "GET"
  if (
    read
      ? action.length !== 0
      : action.length !== 1 || !Object.hasOwn(operations, action[0])
  )
    return fail(404)
  const name = action[0] as Action
  const query = request.nextUrl.searchParams
  if (
    !read &&
    (request.headers.get("origin") !==
      `${request.nextUrl.protocol}//${request.headers.get("host")}` ||
      request.headers.get("content-type")?.split(";")[0] !== "application/json")
  )
    return fail(403)
  if (
    read &&
    (query.getAll("assetId").length !== 1 ||
      query.getAll("workspaceId").length !== 1)
  )
    return fail(400)
  const input = read
    ? scope.safeParse({
        workspaceId: Number(query.get("workspaceId")),
        assetId: Number(query.get("assetId")),
      })
    : operations[name].safeParse(await request.json().catch(() => null))
  if (!input.success) return fail(400)
  const market = fixtureMarket(input.data.assetId)
  if (!market || input.data.workspaceId !== 1) return fail(400)
  const path = read
    ? `/watch-alerts?workspaceId=${input.data.workspaceId}&assetId=${input.data.assetId}`
    : `/watch-alerts/${name}`
  try {
    const data = await fetchAuthenticated<unknown>(path, {
      method: read ? "GET" : "POST",
      body: read ? undefined : JSON.stringify(input.data),
      signal: request.signal,
      redirect: "error",
      headers: { "X-Watch-Fixture": process.env.WATCH_FIXTURE_TOKEN! },
    })
    const result = (read ? list : responseFor(name)).safeParse(data)
    if (!result.success) return fail(502)
    const tasks = responseTasks(result.data)
    if (
      tasks.some(
        (item) =>
          item.streamId !== market.streamId ||
          item.priceBasis !== market.priceBasis ||
          item.symbol !== market.symbol
      )
    )
      return fail(502)
    return NextResponse.json(result.data, { headers })
  } catch (error) {
    const status =
      error instanceof Error && "status" in error ? error.status : 0
    return fail(
      typeof status === "number" &&
        [400, 401, 403, 404, 409, 422, 429, 503].includes(status)
        ? status
        : 502
    )
  }
}

function responseTasks(
  value: Task[] | Task | Impact | { revision: number }
): Task[] {
  if (Array.isArray(value)) return value
  if ("tasks" in value) return value.tasks
  if ("streamId" in value) return [value]
  return []
}
export { handle as GET, handle as POST }
