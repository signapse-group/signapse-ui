import type { ReactNode } from "react"

export const GRAPH_CANVAS_CLASS =
  "@container/graph relative -mx-5 -mt-5 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-card"

export const GRAPH_FILTER_CLASS =
  "h-8 w-32 shrink-0 rounded-lg border-input bg-card text-sm font-medium hover:bg-muted dark:bg-card dark:hover:bg-muted"

export function GraphCanvasHeading({
  title,
  children,
  reserveFilter = false,
}: {
  title: string
  children?: ReactNode
  reserveFilter?: boolean
}) {
  return (
    <div className="pointer-events-none flex w-full min-w-0 items-center justify-between gap-2">
      <h1 className="truncate text-base font-semibold tracking-tight text-foreground/90 select-none [text-shadow:0_0_4px_var(--card),0_0_8px_var(--card)] sm:text-lg">
        {title}
      </h1>
      <div className="pointer-events-auto flex shrink-0 items-center gap-2">
        {children}
        {reserveFilter && (
          <span aria-hidden="true" className="w-32 @max-[480px]/graph:w-8" />
        )}
      </div>
    </div>
  )
}
