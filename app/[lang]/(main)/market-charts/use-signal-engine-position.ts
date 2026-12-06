import { useDrag } from "@use-gesture/react"
import { useEffect, useRef, useState } from "react"

const PANE_MARGIN = 8

type Point = [x: number, y: number]

interface PanelBounds {
  left: number
  top: number
  width: number
  height: number
  maxX: number
  maxY: number
}

function clampPoint([x, y]: Point, maxX: number, maxY: number): Point {
  return [Math.min(maxX, Math.max(0, x)), Math.min(maxY, Math.max(0, y))]
}

export function useSignalEnginePosition(pane: HTMLElement | undefined) {
  const panelRef = useRef<HTMLDivElement>(null)
  const [bounds, setBounds] = useState<PanelBounds | null>(null)
  const [position, setPosition] = useState<Point | null>(null)

  useEffect(() => {
    const panel = panelRef.current
    const parent = panel?.parentElement
    if (!pane || !panel || !parent) return

    const observer = new ResizeObserver(() => {
      const paneRect = pane.getBoundingClientRect()
      const parentRect = parent.getBoundingClientRect()
      const left = Math.ceil(paneRect.left - parentRect.left) + PANE_MARGIN
      const top = Math.ceil(paneRect.top - parentRect.top) + PANE_MARGIN
      const width = Math.max(
        0,
        Math.floor(paneRect.right - parentRect.left) - left - PANE_MARGIN
      )
      const height = Math.max(
        0,
        Math.floor(paneRect.bottom - parentRect.top) - top - PANE_MARGIN
      )
      const maxX = Math.max(0, width - panel.offsetWidth)
      const maxY = Math.max(0, height - panel.offsetHeight)
      setBounds((previous) =>
        previous?.left === left &&
        previous.top === top &&
        previous.width === width &&
        previous.height === height &&
        previous.maxX === maxX &&
        previous.maxY === maxY
          ? previous
          : { left, top, width, height, maxX, maxY }
      )
    })
    observer.observe(pane)
    observer.observe(parent)
    observer.observe(panel)
    return () => observer.disconnect()
  }, [pane])

  const area = pane && bounds?.width && bounds.height ? bounds : null
  const maxX = area?.maxX ?? 0
  const maxY = area?.maxY ?? 0
  const [x, y] = clampPoint(position ?? [maxX, 0], maxX, maxY)
  const bindDrag = useDrag(
    ({ offset, intentional }) => {
      if (intentional) setPosition(clampPoint(offset, maxX, maxY))
    },
    {
      enabled: Boolean(area),
      from: () => [x, y],
      filterTaps: true,
    }
  )

  return { panelRef, area, x, y, bindDrag, setPosition }
}
