"use client"

import { usePreferences } from "@/lib/consent"
import type { ReactNode } from "react"
import { useEffect, useSyncExternalStore } from "react"
import { useRouter } from "next/navigation"

import {
  getBrowserTimeZone,
  setBrowserTimeZoneCookie,
} from "@/app/lib/i18n/time-zone"

const subscribe = () => () => {}
const getServerTimeZone = () => null
const getClientTimeZone = () =>
  typeof window === "undefined" ? null : getBrowserTimeZone()

export function AppTimeZoneSync({
  timeZone,
  timeZoneKnown,
  children,
}: {
  timeZone: string
  timeZoneKnown: boolean
  children: ReactNode
  fallback: ReactNode
}) {
  const allowed = usePreferences()
  const router = useRouter()
  const browserTimeZone = useSyncExternalStore(
    subscribe,
    getClientTimeZone,
    getServerTimeZone
  )

  useEffect(() => {
    if (!allowed) {
      if (timeZoneKnown) router.refresh()
      return
    }
    if (!browserTimeZone) return

    if (!setBrowserTimeZoneCookie(browserTimeZone)) return

    if (!timeZoneKnown || browserTimeZone !== timeZone) {
      router.refresh()
    }
  }, [allowed, browserTimeZone, router, timeZone, timeZoneKnown])

  if (!timeZoneKnown || !allowed)
    return (
      <>
        <small className="text-muted-foreground">{timeZone}</small>
        {children}
      </>
    )

  return children
}
