"use client"

import * as React from "react"

import { Logo } from "@/components/logo"
import { Button } from "@/components/ui/button"
import { PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

import styles from "./market-conversation-assistant.module.css"

const STORAGE_KEY = "signapse.assistant-launcher-side"
const DRAG_THRESHOLD = 8

export type AssistantLauncherSide = "left" | "right"

export function getAssistantLauncherSide(): AssistantLauncherSide {
  try {
    if (window.localStorage.getItem(STORAGE_KEY) === "left") return "left"
  } catch {
    // Storage can be unavailable in restricted browser sessions.
  }
  return "right"
}

export function storeAssistantLauncherSide(side: AssistantLauncherSide) {
  try {
    window.localStorage.setItem(STORAGE_KEY, side)
  } catch {
    // Repositioning still works for the current session.
  }
}

interface AssistantLauncherProps {
  label: string
  open: boolean
  side: AssistantLauncherSide
  onSideChange: (side: AssistantLauncherSide) => void
}

export function AssistantLauncher({
  label,
  open,
  side,
  onSideChange,
}: AssistantLauncherProps) {
  const gesture = React.useRef<{
    id: number
    x: number
    y: number
    direction?: "horizontal" | "vertical"
  } | null>(null)
  const [dragOffset, setDragOffset] = React.useState<number | null>(null)

  function startGesture(event: React.PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0) return
    // A fast first move can leave the button before the drag threshold is crossed.
    event.currentTarget.setPointerCapture(event.pointerId)
    gesture.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    }
  }

  function moveGesture(event: React.PointerEvent<HTMLButtonElement>) {
    const start = gesture.current
    if (!start || start.id !== event.pointerId || !event.buttons) return

    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (!start.direction) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < DRAG_THRESHOLD) return
      start.direction = Math.abs(dx) > Math.abs(dy) ? "horizontal" : "vertical"
    }

    if (start.direction === "horizontal") setDragOffset(dx)
  }

  function endGesture(event: React.PointerEvent<HTMLButtonElement>) {
    const start = gesture.current
    if (!start || start.id !== event.pointerId) return
    if (start.direction === "horizontal") {
      onSideChange(event.clientX < window.innerWidth / 2 ? "left" : "right")
    }
    setDragOffset(null)
  }

  function cancelGesture(event: React.PointerEvent<HTMLButtonElement>) {
    if (gesture.current?.id !== event.pointerId) return
    setDragOffset(null)
  }

  return (
    <PopoverTrigger
      render={
        <Button
          type="button"
          variant="secondary"
          size="icon-lg"
          className={cn(styles.launcher, open && "invisible")}
          data-launcher-side={side}
          data-dragging={dragOffset !== null ? "" : undefined}
          style={
            dragOffset === null ? undefined : { translate: `${dragOffset}px` }
          }
          aria-label={label}
          aria-hidden={open}
          tabIndex={open ? -1 : undefined}
          onPointerDown={startGesture}
          onPointerMove={moveGesture}
          onPointerUp={endGesture}
          onPointerCancel={cancelGesture}
          onLostPointerCapture={cancelGesture}
          onClickCapture={(event) => {
            if (event.detail > 0 && gesture.current?.direction) {
              event.stopPropagation()
              event.preventDefault()
            }
            gesture.current = null
          }}
        >
          <span aria-hidden="true" className={styles.launcherIcon} data-icon="">
            <Logo width={28} height={28} className="pointer-events-none" />
          </span>
          <span aria-hidden="true" className={styles.launcherLabel}>
            {label}
          </span>
        </Button>
      }
    />
  )
}
