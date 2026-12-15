"use client"

import { useEffect, useRef } from "react"
import { usePathname } from "next/navigation"

import { useSidebar } from "@/components/ui/sidebar"

function focusMainContent() {
  document.getElementById("main-content")?.focus({ preventScroll: true })
}

export function RouteFocusManager() {
  const pathname = usePathname()
  const { isMobile, openMobile, setOpenMobile } = useSidebar()
  const previousPathname = useRef(pathname)
  const pendingSidebarPath = useRef<string | null>(null)
  const pendingHistoryPath = useRef<string | null>(null)
  const pendingMobileFocus = useRef(false)

  useEffect(() => {
    function recordSidebarNavigation(event: MouseEvent) {
      const target = event.target
      if (!(target instanceof Element)) {
        pendingSidebarPath.current = null
        return
      }

      const link = target.closest<HTMLAnchorElement>(
        "a[data-sidebar-navigation][href]"
      )
      if (!link) {
        pendingSidebarPath.current = null
        return
      }

      const destination = new URL(link.href, document.baseURI)
      pendingSidebarPath.current =
        destination.origin === window.location.origin
          ? destination.pathname
          : null
    }

    function recordHistoryNavigation() {
      pendingSidebarPath.current = null
      const destination = window.location.pathname
      pendingHistoryPath.current =
        destination === previousPathname.current ? null : destination
    }

    document.addEventListener("click", recordSidebarNavigation, true)
    window.addEventListener("popstate", recordHistoryNavigation, true)
    return () => {
      document.removeEventListener("click", recordSidebarNavigation, true)
      window.removeEventListener("popstate", recordHistoryNavigation, true)
    }
  }, [])

  useEffect(() => {
    if (previousPathname.current === pathname) return

    previousPathname.current = pathname
    // Keep focus already restored by the browser or destination itself.
    const historyFocusWasLost =
      pendingHistoryPath.current === pathname &&
      (document.activeElement === document.body || (isMobile && openMobile))
    const shouldFocusMain =
      pendingSidebarPath.current === pathname || historyFocusWasLost
    pendingSidebarPath.current = null
    pendingHistoryPath.current = null

    if (isMobile && openMobile) {
      pendingMobileFocus.current = shouldFocusMain
      setOpenMobile(false)
      return
    }

    if (shouldFocusMain) focusMainContent()
  }, [isMobile, openMobile, pathname, setOpenMobile])

  useEffect(() => {
    if (!pendingMobileFocus.current || openMobile) return

    pendingMobileFocus.current = false
    focusMainContent()
  }, [openMobile])

  return null
}
