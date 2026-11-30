"use client"

import { Logo } from "@/components/logo"
import { Button } from "@/components/ui/button"
import { PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

import styles from "./market-conversation-assistant.module.css"

const STORAGE_KEY = "signapse.assistant-launcher-side"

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
}

export function AssistantLauncher({
  label,
  open,
  side,
}: AssistantLauncherProps) {
  return (
    <PopoverTrigger
      render={
        <Button
          type="button"
          variant="secondary"
          size="icon-lg"
          className={cn(styles.launcher, open && "invisible")}
          data-launcher-side={side}
          aria-label={label}
          aria-hidden={open}
          tabIndex={open ? -1 : undefined}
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
