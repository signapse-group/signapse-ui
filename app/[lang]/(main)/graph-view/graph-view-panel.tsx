"use client"

import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { CalendarDays } from "lucide-react"

import { getGraphViewForWorkspace } from "@/app/api/graph-view/action"
import {
  graphViewDaysSchema,
  type GraphViewDays,
  type GraphViewEdgeKind,
  type GraphViewNodeKind,
  type GraphViewResponse,
} from "@/app/lib/graph-view/definitions"
import { useLocalization } from "@/app/lib/i18n/provider"
import type { BackendWorkspaceSummary } from "@/app/lib/users/definitions"
import { AccessDenied } from "@/components/access-denied"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

import { GRAPH_FILTER_CLASS } from "./graph-canvas"
import { GraphViewState } from "./graph-view-state"
import { GraphViewStateActions } from "./graph-view-state-actions"
import {
  GRAPH_VIEW_EDGE_KIND_ORDER,
  GRAPH_VIEW_NODE_KIND_ORDER,
  toggleGraphViewKind,
} from "./graph-view-node-filter"
import { SigmaGraphViewEntry } from "./sigma-graph-view-entry"

type GraphViewPanelProps = {
  userId: number
  workspace: BackendWorkspaceSummary
  graphView: GraphViewResponse
  initialWatchlistIsEmpty: boolean | null
  canReadWorkspace: boolean
  canManageWatchlist: boolean
}

type LoadState =
  | "ready"
  | "loading"
  | "permission-denied"
  | "error"
  | "workspace-required"
  | "workspace-changed"

export function GraphViewPanel({
  userId,
  workspace,
  graphView: initialGraphView,
  initialWatchlistIsEmpty,
  canReadWorkspace,
  canManageWatchlist,
}: GraphViewPanelProps) {
  const { dictionary, formatMessage } = useLocalization()
  const copy = dictionary.graphView.demo
  const router = useRouter()
  const [days, setDays] = useState<GraphViewDays>(7)
  const [graphView, setGraphView] = useState<GraphViewResponse | null>(
    initialGraphView
  )
  const [watchlistIsEmpty, setWatchlistIsEmpty] = useState(
    initialWatchlistIsEmpty
  )
  const [enabledNodeKinds, setEnabledNodeKinds] = useState<
    ReadonlySet<GraphViewNodeKind>
  >(() => new Set(GRAPH_VIEW_NODE_KIND_ORDER))
  const [enabledEdgeKinds, setEnabledEdgeKinds] = useState<
    ReadonlySet<GraphViewEdgeKind>
  >(() => new Set(GRAPH_VIEW_EDGE_KIND_ORDER))
  const [loadState, setLoadState] = useState<LoadState>("ready")
  const latestRequest = useRef(0)

  useEffect(
    () => () => {
      latestRequest.current += 1
    },
    []
  )

  async function loadDays(nextDays: GraphViewDays) {
    const request = ++latestRequest.current
    setGraphView(null)
    setLoadState("loading")

    try {
      const result = await getGraphViewForWorkspace(nextDays, {
        userId,
        workspaceId: workspace.id,
      })
      if (request !== latestRequest.current) return

      if (result.kind === "success") {
        setGraphView(result.graphView)
        if (result.graphView.nodes.length > 0) setWatchlistIsEmpty(false)
        setLoadState("ready")
        return
      }

      setLoadState(result.kind)
      if (
        result.kind === "workspace-required" ||
        result.kind === "workspace-changed"
      ) {
        router.refresh()
      }
    } catch {
      if (request === latestRequest.current) setLoadState("error")
    }
  }

  function handleDaysChange(value: string | null) {
    if (value === null) return
    const parsedDays = graphViewDaysSchema.safeParse(Number(value))
    if (!parsedDays.success || parsedDays.data === days) return

    setDays(parsedDays.data)
    void loadDays(parsedDays.data)
  }

  function handleNodeKindToggle(kind: GraphViewNodeKind) {
    setEnabledNodeKinds((current) => toggleGraphViewKind(current, kind))
  }

  function handleEdgeKindToggle(kind: GraphViewEdgeKind) {
    setEnabledEdgeKinds((current) => toggleGraphViewKind(current, kind))
  }

  const timeRangeControl = (
    <SelectTimeRange
      days={days}
      busy={loadState === "loading"}
      onDaysChange={handleDaysChange}
    />
  )

  if (loadState === "permission-denied") {
    return (
      <GraphAccessDenied
        title={dictionary.graphView.title}
        description={dictionary.graphView.readDenied}
        permission="graph-view:read"
      />
    )
  }

  if (loadState === "workspace-required") {
    return canReadWorkspace ? (
      <GraphViewState
        title={copy.workspaceRequired}
        description={copy.workspaceRequiredDescription}
        action={<GraphViewStateActions canChooseWorkspace />}
      />
    ) : (
      <GraphAccessDenied
        title={dictionary.graphView.title}
        description={copy.workspaceReadDenied}
        permission="workspace:read"
      />
    )
  }

  if (loadState === "workspace-changed") {
    return (
      <GraphViewState
        title={copy.workspaceChanged}
        description=""
        role="status"
      />
    )
  }

  if (loadState === "loading") {
    return (
      <GraphViewState
        loading
        title={copy.loadingGraph}
        header={timeRangeControl}
      />
    )
  }

  if (loadState === "error") {
    return (
      <GraphViewState
        title={dictionary.graphView.errorTitle}
        description={dictionary.graphView.errorDescription}
        header={timeRangeControl}
        action={
          <Button
            type="button"
            variant="outline"
            onClick={() => void loadDays(days)}
          >
            {dictionary.common.retry}
          </Button>
        }
        role="alert"
      />
    )
  }

  if (!graphView) {
    return (
      <GraphViewState
        title={dictionary.graphView.errorTitle}
        description={dictionary.graphView.responseInvalid}
        header={timeRangeControl}
        role="alert"
      />
    )
  }

  if (graphView.nodes.length === 0) {
    const watchlistIsConfirmedEmpty = watchlistIsEmpty === true
    return (
      <GraphViewState
        title={
          watchlistIsConfirmedEmpty
            ? copy.emptyWatchlist
            : formatMessage(copy.noEvents, { days })
        }
        icon={<CalendarDays aria-hidden="true" className="size-6" />}
        description={
          watchlistIsConfirmedEmpty
            ? copy.emptyWatchlistDescription
            : copy.noEventsDescription
        }
        header={timeRangeControl}
        action={
          watchlistIsConfirmedEmpty && canManageWatchlist ? (
            <GraphViewStateActions workspace={workspace} />
          ) : undefined
        }
        role="status"
      />
    )
  }

  return (
    <>
      <p className="sr-only" role="status" aria-live="polite">
        {formatMessage(copy.loadedTimeRange, { days })}
      </p>
      <SigmaGraphViewEntry
        graphView={graphView}
        enabledEdgeKinds={enabledEdgeKinds}
        onToggleEdgeKind={handleEdgeKindToggle}
        enabledNodeKinds={enabledNodeKinds}
        onToggleNodeKind={handleNodeKindToggle}
        timeRangeControl={timeRangeControl}
      />
    </>
  )
}

const TIME_RANGE_ITEM_CLASS =
  "min-h-12 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-[-2px] md:min-h-9"

function SelectTimeRange({
  days,
  busy,
  onDaysChange,
}: {
  days: GraphViewDays
  busy: boolean
  onDaysChange: (value: string | null) => void
}) {
  const { dictionary } = useLocalization()
  const copy = dictionary.graphView.demo
  const selectedLabel =
    days === 7
      ? copy.last7Days
      : days === 14
        ? copy.last14Days
        : copy.last30Days

  return (
    <Select value={String(days)} onValueChange={onDaysChange}>
      <SelectTrigger
        aria-label={copy.timeRange}
        aria-busy={busy}
        className={GRAPH_FILTER_CLASS}
      >
        <SelectValue>{selectedLabel}</SelectValue>
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        <SelectGroup>
          <SelectItem value="7" className={TIME_RANGE_ITEM_CLASS}>
            {copy.last7Days}
          </SelectItem>
          <SelectItem value="14" className={TIME_RANGE_ITEM_CLASS}>
            {copy.last14Days}
          </SelectItem>
          <SelectItem value="30" className={TIME_RANGE_ITEM_CLASS}>
            {copy.last30Days}
          </SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

function GraphAccessDenied({
  title,
  description,
  permission,
}: {
  title: string
  description: string
  permission: string
}) {
  return (
    <section className="flex flex-col gap-6">
      <div className="flex max-w-3xl flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">
          {title}
        </h1>
      </div>
      <div className="rounded-[28px] border border-border/80 bg-background/85 p-6 shadow-sm backdrop-blur">
        <AccessDenied description={description} permission={permission} />
      </div>
    </section>
  )
}
