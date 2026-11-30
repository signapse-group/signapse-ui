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

export function TaskProgressGroup({
  steps,
  terminal,
  interrupted,
  labels,
}: {
  steps: CompleteMarketConversationTurnProgressStep[]
  interrupted: boolean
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
      <TraceCollapsible open={open ?? !terminal} onOpenChange={setOpen}>
        <TraceCollapsibleTrigger>
          <TraceLine status={interrupted ? undefined : group.trace}>
            <TraceIcon>
              {interrupted || group.trace === "error" ? (
                <CircleAlertIcon />
              ) : group.trace === "running" ? (
                <LoaderCircleIcon className="animate-spin motion-reduce:animate-none" />
              ) : (
                <CircleCheckIcon />
              )}
            </TraceIcon>
            <TraceTitle>
              {group.trace === "running" && !interrupted
                ? labels.lookupMarketData
                : labels.taskProgress +
                  ": " +
                  (interrupted ? labels.understandingInterrupted : group.title)}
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
                  status={interrupted ? undefined : state.trace}
                  role="status"
                  aria-live="off"
                  aria-label={`${title}: ${state.row}`}
                >
                  <TraceTitle
                    className={
                      step.status === "COMPLETED"
                        ? "wrap-anywhere whitespace-normal text-foreground"
                        : "wrap-anywhere whitespace-normal"
                    }
                  >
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
