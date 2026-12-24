import { useCallback, useLayoutEffect, useRef, useState } from "react"
import dynamic from "next/dynamic"
import type { AppLocale } from "@/app/lib/i18n/config"
import { AlertDialog } from "./alert-dialog"
import { alertCopy } from "./copy"
import type { SavedAlert } from "./contract"
import type { AlertRow, Usage } from "./manager"
import { checkAlertAsset } from "./watchlist"

const WatchlistEditor = dynamic(() =>
  import("@/components/workspace-watchlist-editor").then(
    (m) => m.WorkspaceWatchlistEditor
  )
)
type Result = Awaited<ReturnType<typeof checkAlertAsset>>
type Access = Extract<Result, { kind: "full" }>["access"]

export function useAlertNavigation({
  lang,
  userId,
  workspaceId,
  assetId,
  onNavigate,
  select,
  denyAccess,
  rows,
  usage,
}: {
  lang: AppLocale
  userId?: number
  workspaceId: number
  assetId?: number
  onNavigate?: (id: number) => void
  select: (id: string | null) => void
  denyAccess: (kind: "permission" | "unavailable") => void
  rows: SavedAlert[]
  usage?: Usage
}) {
  const t = alertCopy(lang)
  const drawingGuard = useRef<((proceed: () => void) => void) | null>(null)
  const registerGuard = useCallback((guard: typeof drawingGuard.current) => {
    drawingGuard.current = guard
  }, [])
  const generation = useRef(0)
  const [dialog, setDialog] = useState<{ row: SavedAlert; access?: Access }>()
  const [manage, setManage] = useState<Access>()
  const [state, setState] = useState<
    "checking" | "watchFailed" | "watchDenied"
  >()
  const cancel = useCallback(() => {
    generation.current++
    setDialog(undefined)
    setState(undefined)
    setManage(undefined)
  }, [])
  useLayoutEffect(
    () => () => {
      generation.current++
    },
    [assetId, userId, workspaceId]
  )
  const latest = useRef({ rows, onNavigate })
  useLayoutEffect(() => {
    latest.current = { rows, onNavigate }
  })
  async function focus(item: AlertRow | null, add = false) {
    cancel()
    const row = rows.find((r) => r.id === item?.id)
    if (!row || row.assetId === assetId) {
      select(row?.id ?? null)
      return
    }
    if (!userId || !onNavigate) {
      setState("watchFailed")
      return
    }
    const request = generation.current
    setState("checking")
    // A retry always enters via the row, so an ambiguous PUT is reconciled
    // against a fresh GET before the user can request another write.
    const result = await checkAlertAsset(
      workspaceId,
      userId,
      row.assetId,
      add
    ).catch(() => ({ kind: "error" }) as const)
    const valid = () =>
      generation.current === request &&
      latest.current.rows.some(
        (r) => r.id === row.id && r.assetId === row.assetId
      )
    if (generation.current !== request) return
    setState(undefined)
    if (result.kind === "permission" || result.kind === "unavailable") {
      denyAccess(result.kind)
      return
    }
    if (!valid()) return
    if (result.kind === "listed") {
      const go = () => {
        if (!valid()) return
        latest.current.onNavigate?.(row.assetId)
        select(row.id)
      }
      if (drawingGuard.current) drawingGuard.current(go)
      else go()
    } else if (result.kind === "removed" || result.kind === "full") {
      setDialog({
        row,
        access: result.kind === "full" ? result.access : undefined,
      })
    } else setState(result.kind === "denied" ? "watchDenied" : "watchFailed")
  }
  return {
    drawingGuard: registerGuard,
    focus,
    cancel,
    checking: state === "checking",
    feedback: usage && (
      <>
        {state && (
          <p
            className="px-3 py-1 text-xs"
            role={state === "checking" ? "status" : "alert"}
          >
            {t(state)}
          </p>
        )}
        {dialog && (
          <AlertDialog
            request={{
              kind: dialog.access ? "watchFull" : "removed",
              row: dialog.row,
            }}
            lang={lang}
            now={0}
            rows={rows}
            usage={usage}
            onClose={cancel}
            onConfirm={() => {
              if (dialog.access) {
                setManage(dialog.access)
                setDialog(undefined)
              } else void focus(dialog.row, true)
            }}
          />
        )}
        {manage && (
          <WatchlistEditor
            open
            onOpenChange={cancel}
            workspace={{ id: workspaceId, name: usage.workspace }}
            canReadWatchlist
            {...manage}
          />
        )}
      </>
    ),
  }
}
