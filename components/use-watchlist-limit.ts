"use client"

import * as React from "react"

import { getUsageLimits } from "@/app/api/usage-limits/action"
import { useLocalization } from "@/app/lib/i18n/provider"

export function useWatchlistLimit(enabled: boolean) {
  const { dictionary } = useLocalization()
  const errorFallback = dictionary.watchlist.limitLoadError
  const [limit, setLimit] = React.useState<number | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [attempt, setAttempt] = React.useState(0)
  const requestIdRef = React.useRef(0)

  React.useEffect(() => {
    if (!enabled) return

    const requestId = ++requestIdRef.current

    void getUsageLimits()
      .then((limits) => {
        if (requestId === requestIdRef.current) {
          setLimit(limits.watchlist.limit)
        }
      })
      .catch(() => {
        if (requestId === requestIdRef.current) {
          setError(errorFallback)
        }
      })

    return () => {
      requestIdRef.current += 1
    }
  }, [attempt, enabled, errorFallback])

  return {
    limit,
    error,
    retry: () => {
      setError(null)
      setAttempt((current) => current + 1)
    },
  }
}
