"use client"

import { Logo } from "@/components/logo"
import { Button } from "@/components/ui/button"
import { PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

import styles from "./market-conversation-assistant.module.css"

interface AssistantLauncherProps {
  label: string
  open: boolean
}

export function AssistantLauncher({ label, open }: AssistantLauncherProps) {
  return (
    <PopoverTrigger
      render={
        <Button
          type="button"
          variant="secondary"
          size="icon-lg"
          className={cn(styles.launcher, open && "invisible")}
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
