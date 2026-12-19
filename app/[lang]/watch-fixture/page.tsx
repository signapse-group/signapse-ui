import { notFound } from "next/navigation"
import { watchFixtureEnabled } from "@/app/api/watch-alerts/fixture"
import { fetchAuthenticated } from "@/app/api/auth/action"
import { marketChartDrawingSetResponseSchema } from "@/app/lib/market-charts/definitions"
import { FixtureChart } from "./fixture-chart"

export default async function WatchFixturePage() {
  if (!watchFixtureEnabled()) notFound()
  const saved = marketChartDrawingSetResponseSchema.parse(
    await fetchAuthenticated<unknown>("/watch-alerts/fixture-drawing", {
      redirect: "error",
      headers: { "X-Watch-Fixture": process.env.WATCH_FIXTURE_TOKEN! },
    })
  )
  return <FixtureChart saved={saved} />
}
