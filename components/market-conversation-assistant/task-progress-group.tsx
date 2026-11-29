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
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace"

import type { DemoConversationLabels } from "./history-state"

export function TaskProgressGroup({
  steps,
  terminal,
  labels,
}: {
  steps: CompleteMarketConversationTurnProgressStep[]
  terminal: boolean
  labels: DemoConversationLabels
}) {
  const [open, setOpen] = React.useState<boolean>()
  const states = {
    COMPLETED: {
      trace: undefined,
      title: labels.taskCompleted,
      row: labels.stepCompleted,
    },
    IN_PROGRESS: {
      trace: "running",
      title: labels.taskInProgress,
      row: labels.stepInProgress,
    },
    FAILED: {
      trace: "error",
      title: labels.taskFailed,
      row: labels.stepFailed,
    },
    INCOMPLETE: {
      trace: "error",
      title: labels.stepIncomplete,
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
  const group =
    rows.find(({ step }) => step.status === "FAILED")?.state ??
    rows.find(({ step }) => step.status === "IN_PROGRESS")?.state ??
    states.COMPLETED

  return (
    <Trace>
      <TraceCollapsible
        open={open ?? group.trace === "running"}
        onOpenChange={setOpen}
      >
        <TraceCollapsibleTrigger>
          <TraceLine status={group.trace}>
            <TraceIcon>
              {group.trace === "error" ? (
                <CircleAlertIcon />
              ) : group.trace === "running" ? (
                <LoaderCircleIcon className="animate-spin motion-reduce:animate-none" />
              ) : (
                <CircleCheckIcon />
              )}
            </TraceIcon>
            <TraceTitle>
              {labels.taskProgress}: {group.title}
            </TraceTitle>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent keepMounted>
          <Trace>
            {rows.map(({ step, state }) => {
              const title = step.publicMessage?.trim() || labels.toolStep
              return (
                <TraceLine
                  key={step.stepId}
                  status={state.trace}
                  role="status"
                  aria-label={`${title}: ${state.row}`}
                >
                  <TraceTitle className="wrap-anywhere whitespace-normal">
                    {title}
                  </TraceTitle>
                  <TraceDescription>{state.row}</TraceDescription>
                </TraceLine>
              )
            })}
          </Trace>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  )
}
