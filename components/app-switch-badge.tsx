import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

export function AppSwitchBadge({
  active,
  disabled,
  label,
  children,
  className,
  ...props
}: ComponentProps<"div"> & {
  active: boolean
  disabled: boolean
  label: string
}) {
  return (
    <div
      {...props}
      data-disabled={disabled || undefined}
      className={cn(
        "inline-flex h-8 w-32 items-center justify-between gap-2 rounded-lg border px-2.5 text-sm shadow-xs transition-colors data-[disabled=true]:opacity-60",
        active
          ? "border-(--badge-success-fg)/30 bg-(--badge-success-bg) text-(color:--badge-success-fg)"
          : "border-input bg-card text-muted-foreground",
        className
      )}
    >
      <span className="min-w-14 text-left text-xs font-medium">{label}</span>
      {children}
    </div>
  )
}
