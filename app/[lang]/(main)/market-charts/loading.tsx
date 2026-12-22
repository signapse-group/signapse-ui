import { MarketChartSurfaceSkeleton } from "./market-chart-skeleton"

export default function Loading() {
  return (
    <div
      data-full-canvas=""
      className="-mx-5 -mt-5 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
    >
      <MarketChartSurfaceSkeleton />
    </div>
  )
}
