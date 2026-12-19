import { notFound } from "next/navigation"
import { watchFixtureEnabled } from "@/app/api/watch-alerts/fixture"
import { fetchAuthenticated } from "@/app/api/auth/action"
import { marketChartDrawingSetResponseSchema } from "@/app/lib/market-charts/definitions"
import { FixtureChart } from "./fixture-chart"

export default async function WatchFixturePage({
  searchParams,
}: {
  searchParams: Promise<{ assetId?: string | string[] }>
}) {
  if (!watchFixtureEnabled()) notFound()
  const { assetId: raw = "1" } = await searchParams
  if (raw !== "1" && raw !== "2") notFound()
  const assetId = raw === "2" ? 2 : 1
  const saved = marketChartDrawingSetResponseSchema.parse(
    await fetchAuthenticated<unknown>(
      `/watch-alerts/fixture-drawing?assetId=${assetId}`,
      {
        redirect: "error",
        headers: { "X-Watch-Fixture": process.env.WATCH_FIXTURE_TOKEN! },
      }
    )
  )
  return <FixtureChart key={assetId} assetId={assetId} saved={saved} />
}
