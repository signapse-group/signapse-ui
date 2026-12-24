"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { loadPriceRoute, type PriceScope } from "./price-alert-action"

type Read = Awaited<ReturnType<typeof loadPriceRoute>>

export function usePriceRoute(scope?: PriceScope) {
  const userId = scope?.userId,
    workspaceId = scope?.workspaceId
  const key = userId + "-" + workspaceId
  const [last, setLast] = useState<{ key: string; result: Read }>()
  const result = last?.key === key ? last.result : undefined
  const generation = useRef(0)
  const reload = useCallback(async () => {
    if (!userId || !workspaceId) return
    const current = ++generation.current
    const response = await loadPriceRoute({ userId, workspaceId }).catch(
      () => ({ kind: "error" }) as const
    )
    if (current === generation.current) setLast({ key, result: response })
  }, [key, userId, workspaceId])
  useEffect(() => {
    if (!userId || !workspaceId) return
    void reload()
    window.addEventListener("focus", reload)
    return () => {
      generation.current++
      window.removeEventListener("focus", reload)
    }
  }, [reload, userId, workspaceId])
  const replace = useCallback(
    (next: Read) => {
      generation.current++
      setLast((previous) =>
        previous?.key === key && previous.result.kind === "denied"
          ? previous
          : { key, result: next }
      )
    },
    [key]
  )
  return { result, reload, replace }
}
