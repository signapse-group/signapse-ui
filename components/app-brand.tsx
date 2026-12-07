"use client"

import { useLocalization } from "@/app/lib/i18n/provider"
import { Logo } from "@/components/logo"
import { cn } from "@/lib/utils"

export function AppBrand({ className }: { className?: string }) {
  const { dictionary } = useLocalization()

  return (
    <>
      <Logo width={32} height={32} className="shrink-0" />
      <div className={cn("grid min-w-0 flex-1 text-left text-sm leading-tight", className)}>
        <span className="truncate font-medium">{dictionary.common.appName}</span>
        <span className="truncate text-xs text-muted-foreground">
          {dictionary.common.adminDashboard}
        </span>
      </div>
    </>
  )
}
