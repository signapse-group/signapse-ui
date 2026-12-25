"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"

export function ResizableChartPane({
  children,
  label,
  controls,
  defaultWidth,
  className,
}: {
  children: ReactNode
  label: string
  controls: string
  defaultWidth: (available: number) => number
  className: string
}) {
  const pane = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; width: number } | null>(null)
  const [width, setWidth] = useState<number | null>(null)
  const [available, setAvailable] = useState(0)
  const open = !!children
  useEffect(() => {
    const parent = pane.current?.parentElement
    if (!parent) return
    const measure = () => setAvailable(parent.clientWidth)
    measure()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(measure)
    observer.observe(parent)
    return () => observer.disconnect()
  }, [open])
  if (!open) return null

  const min = Math.min(300, Math.round(available * 0.46))
  const max = Math.max(min, Math.min(720, available - 340))
  const clamp = (value: number) =>
    Math.min(max, Math.max(min, Math.round(value)))
  const current = clamp(width ?? defaultWidth(available))
  return (
    <div
      ref={pane}
      className={className}
      style={{ width: available ? current : undefined }}
    >
      <div
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-controls={controls}
        aria-label={label}
        title={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={current}
        className="absolute inset-y-0 left-0 z-30 hidden w-3 -translate-x-1/2 cursor-col-resize touch-none items-center justify-center outline-none select-none after:h-9 after:w-1 after:rounded-full after:bg-muted-foreground/40 hover:after:bg-sky-500 focus-visible:after:bg-sky-500 active:after:bg-sky-500 md:flex"
        onPointerDown={(event) => {
          if (event.button !== 0 || !event.isPrimary) return
          event.preventDefault()
          event.currentTarget.setPointerCapture(event.pointerId)
          drag.current = { x: event.clientX, width: current }
        }}
        onPointerMove={(event) => {
          if (
            !drag.current ||
            !event.currentTarget.hasPointerCapture(event.pointerId)
          )
            return
          setWidth(clamp(drag.current.width + drag.current.x - event.clientX))
        }}
        onLostPointerCapture={() => {
          drag.current = null
        }}
        onDoubleClick={() => setWidth(null)}
        onKeyDown={(event) => {
          let next: number | null
          switch (event.key) {
            case "ArrowLeft":
              next = clamp(current + 16)
              break
            case "ArrowRight":
              next = clamp(current - 16)
              break
            case "Home":
              next = min
              break
            case "End":
              next = max
              break
            case "Enter":
              next = null
              break
            default:
              return
          }
          event.preventDefault()
          event.stopPropagation()
          setWidth(next)
        }}
      />
      {children}
    </div>
  )
}
