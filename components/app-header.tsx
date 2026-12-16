import type { ReactNode } from "react"

import { AppBreadcrumb } from "@/components/app-breadcrumbs"
import { LanguageSelector } from "@/components/language-selector"
import { MobileMoreMenu } from "@/components/mobile-more-menu"
import { ModeToggle } from "@/components/mode-toggle"
import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"

export function AppHeader({
  toggleLabel,
  workspace,
  notes,
}: {
  toggleLabel: string
  workspace: ReactNode
  notes: ReactNode
}) {
  return (
    <header className="relative grid shrink-0 grid-cols-[3rem_1px_minmax(0,1fr)_auto_3rem] grid-rows-[3.5rem_2.25rem] items-center after:absolute after:inset-x-0 after:top-14 after:border-b after:border-border md:flex md:min-h-12 md:flex-wrap md:gap-2 md:border-b md:px-2 md:py-2 md:after:hidden [&:has([data-breadcrumb-desktop]:focus-within)_[data-breadcrumb-mobile]]:hidden [&:has([data-breadcrumb-mobile]:focus-within)_[data-breadcrumb-desktop]]:hidden">
      <SidebarTrigger
        aria-label={toggleLabel}
        className="col-start-1 row-start-1 h-11 w-12 md:order-1 md:size-7"
      />
      <Separator
        orientation="vertical"
        className="col-start-2 row-start-1 data-[orientation=vertical]:h-4 md:order-2 md:mr-2 md:data-[orientation=vertical]:h-8 max-md:data-vertical:self-center"
      />
      <div
        data-breadcrumb-desktop
        className="col-span-5 row-start-2 hidden min-w-0 px-4 focus-within:block md:order-3 md:block md:flex-[1_1_auto] md:px-0"
      >
        <AppBreadcrumb />
      </div>
      <div className="contents md:order-4 md:ml-auto md:flex md:min-w-min md:flex-wrap md:items-center md:justify-end md:gap-2">
        {workspace ? (
          <div className="col-start-3 row-start-1 min-w-0 pr-0.5 pl-2 md:order-4 md:px-0">
            {workspace}
          </div>
        ) : null}
        {notes ? (
          <div className="col-start-4 row-start-1 flex h-11 w-[3.125rem] items-center pl-1.5 md:order-5 md:h-auto md:w-auto md:pl-0">
            {notes}
          </div>
        ) : null}
        <div className="col-span-5 row-start-3 hidden justify-self-end focus-within:block has-[[aria-expanded=true]]:block md:order-6 md:block">
          <LanguageSelector />
        </div>
        <div className="col-span-5 row-start-3 hidden justify-self-end focus-within:block has-[[aria-expanded=true]]:block md:order-7 md:block">
          <ModeToggle />
        </div>
        <div className="col-start-5 row-start-1 md:order-8 md:hidden md:focus-within:block md:has-[[aria-expanded=true]]:block">
          <MobileMoreMenu />
        </div>
      </div>
      <div
        data-breadcrumb-mobile
        className="col-span-5 row-start-2 min-w-0 px-4 md:order-3 md:hidden md:flex-1 md:px-0 md:focus-within:block"
      >
        <AppBreadcrumb />
      </div>
    </header>
  )
}
