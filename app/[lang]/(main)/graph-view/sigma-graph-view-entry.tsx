"use client"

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
    loading: () => (
      <div
        data-full-canvas=""
        className="relative -mx-5 -mt-5 min-h-[24rem] w-[calc(100%+2.5rem)] flex-1 overflow-hidden bg-card min-[1440px]:m-0 min-[1440px]:min-h-[36rem] min-[1440px]:w-full min-[1440px]:rounded-xl min-[1440px]:border min-[1440px]:shadow-sm"
      />
    ),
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
