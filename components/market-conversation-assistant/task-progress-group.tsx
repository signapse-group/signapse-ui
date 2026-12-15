"use client"

import * as React from "react"
import {
  CircleAlertIcon,
  CircleCheckIcon,
  LoaderCircleIcon,
} from "lucide-react"

import type { CompleteMarketConversationTurnProgressStep } from "@/app/lib/market-query/turn-progress"
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace"

import type { DemoConversationLabels } from "./history-state"

export function useStopPreservedDefault(
  open: boolean,
  stopRequested?: boolean
) {
  const [previous, setPrevious] = React.useState(open)
  if (!stopRequested && previous !== open) setPrevious(open)
  return stopRequested ? previous : open
}

export function TaskProgressGroup({
  steps,
  terminal,
  interrupted,
  stopRequested,
  restored,
  labels,
}: {
  steps: CompleteMarketConversationTurnProgressStep[]
  interrupted: boolean
  terminal: boolean
  stopRequested?: boolean
  restored?: boolean
  labels: DemoConversationLabels
}) {
  const [open, setOpen] = React.useState<boolean>()
  const defaultOpen = useStopPreservedDefault(
    Boolean(restored) || !terminal,
    stopRequested
  )
  const states = {
    COMPLETED: {
      trace: undefined,
      row: labels.stepCompleted,
    },
    IN_PROGRESS: {
      trace: "running",
      row: labels.stepInProgress,
    },
    FAILED: {
      trace: "error",
      row: labels.stepFailed,
    },
    INCOMPLETE: {
      trace: "error",
      row: labels.stepIncomplete,
    },
  } as const
  const rows = steps.map((step) => ({
    step,
    state:
      terminal && step.status === "IN_PROGRESS"
        ? states.INCOMPLETE
        : states[step.status],
  }))
  const expanded = open ?? defaultOpen
  const running =
    !interrupted && rows.some(({ state }) => state.trace === "running")
  const completed = steps.every((step) => step.status === "COMPLETED")
  const StatusIcon = completed ? CircleCheckIcon : CircleAlertIcon

  return (
    <Trace>
      <TraceCollapsible open={expanded} onOpenChange={setOpen}>
        <TraceCollapsibleTrigger>
          <TraceLine status={!expanded && running ? "running" : undefined}>
            <TraceIcon>
              {running ? (
                <LoaderCircleIcon className="animate-spin motion-reduce:animate-none" />
              ) : (
                <StatusIcon />
              )}
            </TraceIcon>
            <TraceTitle>{labels.taskProgress}</TraceTitle>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent keepMounted>
          <Trace>
            {rows.map(({ step, state }) => {
              const title = step.publicMessage?.trim() || labels.toolStep
              return (
                <TraceLine
                  key={step.stepId}
                  status={interrupted ? undefined : state.trace}
                  role="status"
                  aria-live={restored ? "off" : undefined}
                  aria-label={`${title}: ${state.row}`}
                >
                  <TraceTitle className="wrap-anywhere whitespace-normal">
                    {title}
                  </TraceTitle>
                </TraceLine>
              )
            })}
          </Trace>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  )
}
