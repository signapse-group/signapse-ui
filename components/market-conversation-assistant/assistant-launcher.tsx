"use client"

import { useDrag } from "@use-gesture/react"
import { domAnimation, LazyMotion, useReducedMotion } from "motion/react"
import * as m from "motion/react-m"
import { useEffect, useRef, useState, type CSSProperties } from "react"

import { Logo } from "@/components/logo"
import { Button } from "@/components/ui/button"
import { PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

import styles from "./market-conversation-assistant.module.css"

const STORAGE_KEY = "signapse.assistant-launcher-position"
const DRAG_THRESHOLD = 8
const LAUNCHER_SIZE = 48
// The label starts 46px from the outer edge and ends with the same 10px inset as the logo.
const LABEL_AND_LOGO_INSETS = 56
const REVEAL_SPRING = {
  type: "spring",
  visualDuration: 0.2,
  bounce: 0,
} as const

export interface LauncherPosition {
  x: number
  y: number
}

function clampRatio(value: number) {
  return Math.max(0, Math.min(1, value))
}

export function getAssistantLauncherPosition(): LauncherPosition {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (stored) {
      const position = JSON.parse(stored)
      if (Number.isFinite(position?.x) && Number.isFinite(position?.y)) {
        return { x: clampRatio(position.x), y: clampRatio(position.y) }
      }
    }
    if (
      window.localStorage.getItem("signapse.assistant-launcher-side") === "left"
    ) {
      return { x: 0, y: 1 }
    }
  } catch {
    // Storage may be unavailable in restricted browser sessions.
  }
  return { x: 1, y: 1 }
}

export function storeAssistantLauncherPosition(position: LauncherPosition) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(position))
  } catch {
    // Keep the selected position in memory when storage is unavailable.
  }
}

function moveByPixels(
  position: LauncherPosition,
  area: DOMRect,
  dx: number,
  dy: number
): LauncherPosition {
  return {
    x: clampRatio(position.x + dx / Math.max(1, area.width - LAUNCHER_SIZE)),
    y: clampRatio(position.y + dy / Math.max(1, area.height - LAUNCHER_SIZE)),
  }
}

const arrowSteps: Record<string, readonly [number, number] | undefined> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

interface AssistantLauncherProps {
  label: string
  placementLabel: string
  open: boolean
  position: LauncherPosition
  sidebarWidth: string
  placing: boolean
  onCancelPlacement: () => void
  onPositionChange: (position: LauncherPosition) => void
}

export function AssistantLauncher({
  label,
  placementLabel,
  open,
  position,
  sidebarWidth,
  placing,
  onCancelPlacement,
  onPositionChange,
}: AssistantLauncherProps) {
  const [drag, setDrag] = useState<LauncherPosition | null>(null)
  const [hovered, setHovered] = useState(false)
  const [keyboardFocused, setKeyboardFocused] = useState(false)
  const [labelWidth, setLabelWidth] = useState(90)
  const reduceMotion = useReducedMotion()
  const areaRef = useRef<HTMLDivElement>(null)
  const labelRef = useRef<HTMLSpanElement>(null)
  const suppressPointerClick = useRef(false)
  const expanded = !open && !placing && !drag && (hovered || keyboardFocused)
  const revealToLeft = position.x >= 0.5
  const instant = reduceMotion || Boolean(drag)

  useEffect(() => {
    const labelElement = labelRef.current
    if (!labelElement || typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setLabelWidth(entry.contentRect.width)
    })
    observer.observe(labelElement)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!placing) return
    function cancelOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") onCancelPlacement()
    }
    window.addEventListener("keydown", cancelOnEscape)
    return () => window.removeEventListener("keydown", cancelOnEscape)
  }, [placing, onCancelPlacement])

  const bindDrag = useDrag(
    ({ active, intentional, initial, xy, event }) => {
      if (!intentional) {
        if (!active) setDrag(null)
        return
      }

      const area = areaRef.current?.getBoundingClientRect()
      if (!area) return
      suppressPointerClick.current = true

      const dropped = event.type === "pointerup" || event.type === "mouseup"
      const point =
        dropped && event instanceof MouseEvent
          ? [event.clientX, event.clientY]
          : xy
      const next = moveByPixels(
        position,
        area,
        point[0] - initial[0],
        point[1] - initial[1]
      )

      if (active) {
        setDrag(next)
      } else {
        setDrag(null)
        if (dropped) {
          onPositionChange(next)
        }
      }
    },
    {
      enabled: !open,
      threshold: DRAG_THRESHOLD,
      pointer: { keys: false },
    }
  )

  return (
    <div
      ref={areaRef}
      className={styles.launcherArea}
      style={
        {
          "--assistant-sidebar-width": sidebarWidth,
          "--launcher-x": (drag ?? position).x,
          "--launcher-y": (drag ?? position).y,
        } as CSSProperties
      }
    >
      {placing && !open ? (
        <button
          type="button"
          tabIndex={-1}
          aria-label={placementLabel}
          className={styles.launcherPlacementTarget}
          onPointerDown={(event) => event.preventDefault()}
          onClick={(event) => {
            const rect = event.currentTarget.getBoundingClientRect()
            onPositionChange(
              moveByPixels(
                { x: 0, y: 0 },
                rect,
                event.clientX - rect.left - LAUNCHER_SIZE / 2,
                event.clientY - rect.top - LAUNCHER_SIZE / 2
              )
            )
          }}
        >
          <span className={styles.launcherPlacementHint}>{placementLabel}</span>
        </button>
      ) : null}
      <PopoverTrigger
        render={
          <Button
            {...bindDrag()}
            onPointerEnter={(event) => {
              if (event.pointerType !== "touch") setHovered(true)
            }}
            onPointerLeave={() => setHovered(false)}
            onFocus={(event) => {
              setKeyboardFocused(event.currentTarget.matches(":focus-visible"))
            }}
            onBlur={() => setKeyboardFocused(false)}
            onPointerDownCapture={() => {
              suppressPointerClick.current = false
            }}
            onClickCapture={(event) => {
              if (event.detail > 0 && suppressPointerClick.current) {
                event.preventDefault()
                event.stopPropagation()
              }
            }}
            onKeyDown={(event) => {
              const step = arrowSteps[event.key]
              const area = areaRef.current?.getBoundingClientRect()
              if (
                !step ||
                !area ||
                event.altKey ||
                event.ctrlKey ||
                event.metaKey
              )
                return
              event.preventDefault()
              const distance = event.shiftKey ? 48 : 12
              onPositionChange(
                moveByPixels(
                  position,
                  area,
                  step[0] * distance,
                  step[1] * distance
                )
              )
            }}
            type="button"
            variant="secondary"
            size="icon-lg"
            className={cn(styles.launcher, open && "invisible")}
            data-dragging={drag ? "" : undefined}
            aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown"
            aria-label={label}
            aria-hidden={open}
            tabIndex={open ? -1 : undefined}
          >
            <LazyMotion features={domAnimation} strict>
              <m.span
                aria-hidden="true"
                className={styles.launcherFace}
                data-direction={revealToLeft ? "left" : "right"}
                data-expanded={expanded ? "" : undefined}
                initial={false}
                animate={{
                  width: expanded
                    ? labelWidth + LABEL_AND_LOGO_INSETS
                    : LAUNCHER_SIZE,
                }}
                transition={instant ? { duration: 0 } : REVEAL_SPRING}
              >
                <m.span
                  ref={labelRef}
                  className={styles.launcherLabel}
                  initial={false}
                  animate={{
                    opacity: expanded ? 1 : 0,
                    x: expanded || instant ? 0 : revealToLeft ? 4 : -4,
                  }}
                  transition={{ duration: instant ? 0 : 0.13, ease: "easeOut" }}
                >
                  {label}
                </m.span>
              </m.span>
            </LazyMotion>
            <span
              aria-hidden="true"
              className={styles.launcherIcon}
              data-icon=""
            >
              <Logo width={28} height={28} className="pointer-events-none" />
            </span>
          </Button>
        }
      />
    </div>
  )
}
