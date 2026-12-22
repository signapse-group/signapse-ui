"use client"

import { useLocalization } from "@/app/lib/i18n/provider"
import { Skeleton } from "@/components/ui/skeleton"
import { GraphViewState } from "./graph-view-state"

export function SigmaGraphViewSkeleton() {
  const { dictionary } = useLocalization()
  return (
    <GraphViewState
      loading
      title={dictionary.common.loading}
      header={<Skeleton className="h-8 w-32 motion-reduce:animate-none" />}
    />
  )
}
