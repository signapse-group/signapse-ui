"use client"

import { useLocalization } from "@/app/lib/i18n/provider"
import { GraphViewState } from "./graph-view-state"

export function SigmaGraphViewSkeleton() {
  const { dictionary } = useLocalization()
  return (
    <GraphViewState loading title={dictionary.graphView.demo.loadingGraph} />
  )
}
