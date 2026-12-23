"use client"

import type { ReactNode } from "react"
import { useLocalization } from "@/app/lib/i18n/provider"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { GraphLoadingSignal } from "./graph-loading-signal"
import { GRAPH_CANVAS_CLASS, GraphCanvasHeading } from "./graph-canvas"

export function GraphViewState({
  loading,
  title,
  description,
  icon,
  header,
  action,
  role,
}: {
  title: string
  loading?: boolean
  description?: string
  icon?: ReactNode
  header?: ReactNode
  action?: ReactNode
  role?: "status" | "alert"
}) {
  const { dictionary } = useLocalization()

  return (
    <section data-full-canvas="" className={GRAPH_CANVAS_CLASS}>
      <div className="absolute inset-x-4 top-3 z-10 min-[1440px]:top-4">
        <GraphCanvasHeading
          title={dictionary.graphView.title}
          reserveFilter={loading && !!header}
        >
          {header}
        </GraphCanvasHeading>
      </div>
      {loading ? (
        <GraphLoadingIndicator message={title} />
      ) : (
        <div className="flex flex-1 items-center justify-center overflow-y-auto px-4 pt-14 pb-4">
          <Empty className="min-h-[11.25rem] w-full max-w-sm flex-none gap-3 rounded-2xl border border-solid border-border/80 bg-background/85 p-6 shadow-sm backdrop-blur">
            {icon ? (
              <EmptyMedia variant="default" className="text-muted-foreground">
                {icon}
              </EmptyMedia>
            ) : null}
            <EmptyHeader
              role={role}
              aria-live={role === "status" ? "polite" : undefined}
            >
              <EmptyTitle className="text-lg font-semibold sm:text-xl">
                {title}
              </EmptyTitle>
              {description ? (
                <EmptyDescription>{description}</EmptyDescription>
              ) : null}
            </EmptyHeader>
            {action}
          </Empty>
        </div>
      )}
    </section>
  )
}

export function GraphLoadingIndicator({ message }: { message: string }) {
  return (
    <div
      role="status"
      className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 text-sm text-muted-foreground"
    >
      <GraphLoadingSignal />
      {message}
    </div>
  )
}
