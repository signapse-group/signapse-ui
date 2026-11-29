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
  labels,
}: {
  steps: CompleteMarketConversationTurnProgressStep[]
  labels: DemoConversationLabels
}) {
  const [open, setOpen] = React.useState<boolean>()
  const status = steps.some((step) => step.status === "FAILED")
    ? "error"
    : steps.some((step) => step.status === "IN_PROGRESS")
      ? "running"
      : undefined
  const statusLabel =
    status === "error"
      ? labels.taskFailed
      : status === "running"
        ? labels.taskInProgress
        : labels.taskCompleted
  const rowLabels = {
    COMPLETED: labels.stepCompleted,
    IN_PROGRESS: labels.stepInProgress,
    FAILED: labels.stepFailed,
  }

  return (
    <Trace>
      <TraceCollapsible
        open={open ?? status === "running"}
        onOpenChange={setOpen}
      >
        <TraceCollapsibleTrigger>
          <TraceLine status={status}>
            <TraceIcon>
              {status === "error" ? (
                <CircleAlertIcon />
              ) : status === "running" ? (
                <LoaderCircleIcon className="animate-spin motion-reduce:animate-none" />
              ) : (
                <CircleCheckIcon />
              )}
            </TraceIcon>
            <TraceTitle>
              {labels.taskProgress}: {statusLabel}
            </TraceTitle>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent keepMounted>
          <Trace>
            {steps.map((step) => {
              const title = step.publicMessage?.trim() || labels.toolStep
              return (
                <TraceLine
                  key={step.stepId}
                  status={
                    step.status === "FAILED"
                      ? "error"
                      : step.status === "IN_PROGRESS"
                        ? "running"
                        : undefined
                  }
                  role="status"
                  aria-label={`${title}: ${rowLabels[step.status]}`}
                >
                  <TraceTitle className="wrap-anywhere whitespace-normal">
                    {title}
                  </TraceTitle>
                  <TraceDescription>{rowLabels[step.status]}</TraceDescription>
                </TraceLine>
              )
            })}
          </Trace>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  )
}
