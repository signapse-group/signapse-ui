"use client"

import { SigmaGraphViewSkeleton } from "./page-skeleton"
import dynamic from "next/dynamic"
import type { ReactNode } from "react"

import type { GraphViewDemoEdgeCount } from "@/app/lib/graph-view/demo-fixture"
import type {
  GraphViewNodeKind,
  GraphViewResponse,
} from "@/app/lib/graph-view/definitions"

const SigmaGraphView = dynamic(
  () => import("./sigma-graph-view").then((module) => module.SigmaGraphView),
  {
    loading: () => <SigmaGraphViewSkeleton />,
    ssr: false,
  }
)

export function SigmaGraphViewEntry({
  initialEdgeCount,
  graphView,
  enabledNodeKinds,
  onToggleNodeKind,
  timeRangeControl,
}: {
  initialEdgeCount?: GraphViewDemoEdgeCount
  graphView?: GraphViewResponse
  enabledNodeKinds?: ReadonlySet<GraphViewNodeKind>
  onToggleNodeKind?: (kind: GraphViewNodeKind) => void
  timeRangeControl?: ReactNode
}) {
  return (
    <SigmaGraphView
      initialEdgeCount={initialEdgeCount}
      graphView={graphView}
      enabledNodeKinds={enabledNodeKinds}
      onToggleNodeKind={onToggleNodeKind}
      timeRangeControl={timeRangeControl}
    />
  )
}
