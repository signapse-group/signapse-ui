"use client"

import type { ReactNode } from "react"
import { useLocalization } from "@/app/lib/i18n/provider"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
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
      <div className="absolute inset-x-4 top-3 z-10 flex flex-wrap items-start justify-between gap-3 min-[1440px]:top-4">
        <GraphCanvasHeading title={dictionary.graphView.title}>
          {header}
        </GraphCanvasHeading>
        {loading && (
          <div aria-hidden="true" className="hidden gap-2 min-[1440px]:flex">
            {[1, 2, 3, 4].map((key) => (
              <Skeleton
                key={key}
                className="h-8 w-28 rounded-full motion-reduce:animate-none"
              />
            ))}
          </div>
        )}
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

function GraphLoadingIndicator({ message }: { message: string }) {
  return (
    <div
      role="status"
      className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 text-sm text-muted-foreground"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 160 88"
        className="w-36 motion-safe:animate-pulse"
      >
        <path
          d="M12 49 49 16 80 44 52 76 12 49M80 44 116 12 148 42 119 73 80 44"
          fill="none"
          stroke="currentColor"
          strokeOpacity=".4"
          strokeWidth="1.5"
        />
        <g fill="currentColor" opacity=".6">
          <circle cx="12" cy="49" r="5" />
          <circle cx="49" cy="16" r="7" />
          <circle cx="52" cy="76" r="4" />
          <circle cx="116" cy="12" r="4" />
          <circle cx="148" cy="42" r="6" />
          <circle cx="119" cy="73" r="7" />
        </g>
        <circle cx="80" cy="44" r="10" className="fill-primary" />
      </svg>
      {message}
    </div>
  )
}
