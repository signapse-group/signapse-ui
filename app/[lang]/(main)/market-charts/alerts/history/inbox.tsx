"use client"
import { useEffect, useRef, useState } from "react"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import type { AppLocale } from "@/app/lib/i18n/config"
import { useBrowserTimeZone } from "@/app/lib/i18n/browser-time-zone"
import { useIsMobile } from "@/hooks/use-mobile"
import { readHistory } from "./action"
import { pageSize, type HistoryRecord, type Owner } from "./contract"
import type { Summary } from "./feed"
import { LiveHistory } from "./live"
import { historyCopy, type HistoryTarget } from "./model"
import { AlertNotifications } from "./notifications"
import { toEvent } from "./snapshot"
import { subscribe } from "./stream"

type Inbox = {
  singles: HistoryRecord[]
  overflow: number
  missed?: Summary
}
const empty: Inbox = { singles: [], overflow: 0 }

export function AlertInbox({
  userId,
  workspaceId,
  workspace,
  lang,
}: Owner & { workspace: string; lang: AppLocale }) {
  const [state, setState] = useState<Inbox>(empty)
  const [target, setTarget] = useState<HistoryTarget>()
  const [active, setActive] = useState(false)
  const [error, setError] = useState(false)
  const [assets, setAssets] = useState<number>()
  const stream = useRef<ReturnType<typeof subscribe> | null>(null)
  const queue = useRef<string[]>([])
  const d = historyCopy[lang]
  const zone = useBrowserTimeZone()
  const mobile = useIsMobile()
  useEffect(() => {
    const listener = subscribe(
      { userId, workspaceId },
      {
        ready() {
          setActive(true)
          setError(false)
        },
        error() {
          setError(true)
        },
        denied() {
          queue.current = []
          setState(empty)
          setTarget(undefined)
          setActive(false)
          setError(false)
          window.dispatchEvent(new Event("alert-history-denied"))
        },
        inactive() {
          queue.current = []
          setActive(false)
          setState((old) => ({ ...old, singles: [] }))
        },
        unavailable(id) {
          setState((old) => ({
            ...old,
            singles: old.singles.filter((e) => e.eventId !== id),
            missed: old.missed?.summaryId === id ? undefined : old.missed,
          }))
        },
        events(records) {
          queue.current.push(...records.map((r) => r.eventId))
          setState((old) => {
            const all = [...old.singles, ...records]
            return {
              ...old,
              singles: all.slice(0, 3),
              overflow: old.overflow + Math.max(0, all.length - 3),
            }
          })
        },
        missed(summary) {
          setAssets(undefined)
          setState((old) => ({ ...old, missed: summary }))
        },
      }
    )
    stream.current = listener
    return () => listener.stop()
  }, [userId, workspaceId])
  const { missed } = state
  useEffect(() => {
    if (!active) return
    for (const eventId of queue.current.splice(0))
      stream.current?.displayed({ eventId }, [eventId])
  }, [active, state])
  useEffect(() => {
    if (!missed) return
    const { summaryId, eventIds } = missed
    stream.current?.displayed({ summaryId }, eventIds)
    let live = true
    // The summary contract only supplies IDs. Derive asset count from that fixed set.
    async function count() {
      const ids = new Set<number>()
      for (let i = 0; i < eventIds.length; i += pageSize) {
        const batch = eventIds.slice(i, i + pageSize)
        const result = await readHistory(
          { userId, workspaceId },
          { page: 0, outcome: "TRIGGERED", eventIds: batch }
        )
        if (!live) return
        if (result.kind === "permission") {
          setState(empty)
          return
        }
        if (result.kind !== "ready" || result.records.length !== batch.length)
          return
        for (const record of result.records) ids.add(record.assetId)
      }
      if (live) setAssets(ids.size)
    }
    void count().catch(() => {
      if (live) setError(true)
    })
    return () => {
      live = false
    }
  }, [missed, userId, workspaceId])
  function dismiss(id: string) {
    setState((old) =>
      id === "summary"
        ? { ...old, missed: undefined }
        : id === "overflow"
          ? { ...old, overflow: 0 }
          : { ...old, singles: old.singles.filter((e) => e.eventId !== id) }
    )
  }
  function open(target: HistoryTarget) {
    const request = new CustomEvent("alert-history-open", {
      cancelable: true,
      detail: { userId, workspaceId, target },
    })
    if (window.dispatchEvent(request)) setTarget(target)
    else setTarget(undefined)
  }
  return (
    <>
      {error && (
        <p
          role="status"
          className="fixed right-4 bottom-4 z-50 max-w-xs rounded-lg border bg-popover p-3 text-sm text-popover-foreground shadow"
        >
          {d.loadingNotifications}
        </p>
      )}
      {active && (
        <AlertNotifications
          lang={lang}
          workspace={workspace}
          events={state.singles.map((e) => toEvent(e, workspace, lang, zone))}
          live={{
            overflow: state.overflow,
            missed: missed ? { eventIds: missed.eventIds, assets } : undefined,
            dismiss,
          }}
          onOpen={open}
        />
      )}
      {target && (
        <Sheet
          open
          onOpenChange={(open) => {
            if (!open) setTarget(undefined)
          }}
        >
          <SheetContent
            side={mobile ? "bottom" : "right"}
            className="gap-0 data-[side=bottom]:h-[66svh] data-[side=right]:w-full"
          >
            <SheetHeader className="border-b">
              <SheetTitle>{d.history}</SheetTitle>
            </SheetHeader>
            <LiveHistory
              userId={userId}
              workspaceId={workspaceId}
              workspace={workspace}
              lang={lang}
              target={target}
            />
          </SheetContent>
        </Sheet>
      )}
    </>
  )
}
