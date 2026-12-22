import type { ReactNode } from "react"

export const GRAPH_CANVAS_CLASS =
  "relative -mx-5 -mt-5 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-card"

export function GraphCanvasHeading({
  title,
  children,
}: {
  title: string
  children?: ReactNode
}) {
  return (
    <div className="pointer-events-auto flex flex-wrap items-center gap-3">
      <h1 className="sr-only text-xl font-semibold tracking-tight min-[1440px]:not-sr-only">
        {title}
      </h1>
      {children}
    </div>
  )
}
