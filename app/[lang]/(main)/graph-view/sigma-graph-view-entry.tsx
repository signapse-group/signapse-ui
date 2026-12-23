"use client"

import { SigmaGraphViewSkeleton } from "./page-skeleton"
import dynamic from "next/dynamic"
import type { ReactNode } from "react"

import type { GraphViewDemoEdgeCount } from "@/app/lib/graph-view/demo-fixture"
import type {
  GraphViewEdgeKind,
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
  enabledEdgeKinds,
  onToggleEdgeKind,
  timeRangeControl,
}: {
  initialEdgeCount?: GraphViewDemoEdgeCount
  graphView?: GraphViewResponse
  enabledEdgeKinds?: ReadonlySet<GraphViewEdgeKind>
  onToggleEdgeKind?: (kind: GraphViewEdgeKind) => void
  enabledNodeKinds?: ReadonlySet<GraphViewNodeKind>
  onToggleNodeKind?: (kind: GraphViewNodeKind) => void
  timeRangeControl?: ReactNode
}) {
  return (
    <SigmaGraphView
      initialEdgeCount={initialEdgeCount}
      graphView={graphView}
      enabledEdgeKinds={enabledEdgeKinds}
      onToggleEdgeKind={onToggleEdgeKind}
      enabledNodeKinds={enabledNodeKinds}
      onToggleNodeKind={onToggleNodeKind}
      timeRangeControl={timeRangeControl}
    />
  )
}
