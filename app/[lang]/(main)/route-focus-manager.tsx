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

    document.addEventListener("click", recordSidebarNavigation, true)
    return () =>
      document.removeEventListener("click", recordSidebarNavigation, true)
  }, [])

  useEffect(() => {
    if (previousPathname.current === pathname) return

    previousPathname.current = pathname
    const shouldFocusMain = pendingSidebarPath.current === pathname
    pendingSidebarPath.current = null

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
