import { canAccessMarketChartWorkbench } from "@/app/lib/market-charts/permissions"
import { getCurrentPermissions } from "@/app/lib/permissions-server"
import { notFound } from "next/navigation"
import { isP0FixtureModeEnabled } from "@/app/lib/dev-auth-mode"

export default async function AlertReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string }>
}) {
  const local =
    process.env.NODE_ENV === "development" && isP0FixtureModeEnabled()
  if (!local) {
    if (process.env.SIGNAPSE_ALERT_REVIEW !== "enabled") notFound()
    if (!canAccessMarketChartWorkbench(await getCurrentPermissions()))
      notFound()
  }
  const { AlertReview } =
    await import("../(main)/market-charts/alerts/review-entry")
  const { state } = await searchParams
  const scenario = typeof state === "string" ? state : "manager"
  return <AlertReview key={scenario} scenario={scenario} />
}
