import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { type ReactNode } from "react"
import { AssetsInFocusSkeleton } from "../dashboard/assets-in-focus"
import { EventTimelineSkeleton } from "../dashboard/event-timeline"
import { LatestNewsSkeleton } from "../dashboard/latest-news"
import { MarketNarrativesSkeleton } from "../dashboard/market-narratives"
import { TradingSnapshotSkeleton } from "../dashboard/trading-snapshot"

export function WorkspaceOverviewShell({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-4 sm:gap-6">{children}</div>
}

export function WorkspaceOverviewSkeleton() {
  return (
    <WorkspaceOverviewShell>
      <>
        <Card size="sm">
          <CardHeader>
            <CardTitle>
              <Skeleton className="h-7 w-full max-w-md" />
            </CardTitle>
            <CardDescription>
              <Skeleton className="h-4 w-full max-w-3xl" />
            </CardDescription>
            <CardAction>
              <Skeleton className="h-9 w-44" />
            </CardAction>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-2">
              <Skeleton className="h-4 w-48" />
              <div className="flex flex-col gap-1">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-4 w-full max-w-lg" />
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 8 }).map((_, index) => (
                  <Skeleton key={index} className="h-16 rounded-lg" />
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
        <TradingSnapshotSkeleton />
        <div className="grid min-w-0 gap-4 min-[1440px]:grid-cols-12">
          <div className="min-w-0 min-[1440px]:col-span-8">
            <EventTimelineSkeleton />
          </div>
          <div className="min-w-0 min-[1440px]:col-span-4">
            <LatestNewsSkeleton />
          </div>
        </div>
        <div className="grid min-w-0 gap-4 min-[1440px]:grid-cols-12">
          <div className="min-w-0 min-[1440px]:col-span-7">
            <AssetsInFocusSkeleton />
          </div>
          <div className="min-w-0 min-[1440px]:col-span-5">
            <MarketNarrativesSkeleton />
          </div>
        </div>
      </>
    </WorkspaceOverviewShell>
  )
}
