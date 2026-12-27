import { useEffect, useRef, useState } from "react"
import type { AppLocale } from "@/app/lib/i18n/config"
import { previewAlert } from "../action"
import { encodeRule } from "../contract"
import {
  isAdvanced,
  conditionType,
  leaves,
  validRule,
  type Rule,
} from "./model"
import { previewFor, type ReadingResponse } from "./reading"

type Draft = { rule: Rule; assetId: number }
type Snapshot = {
  rule: Rule
  assetId: number
  workspaceId: number
  sample?: ReadingResponse
}
export function useConditionPreview(
  workspaceId: number,
  draft: Draft | undefined,
  lang: AppLocale,
  userId?: number,
  onDenied?: () => void
) {
  const [snapshot, setSnapshot] = useState<Snapshot>()
  const identity = useRef({ id: "", revision: 0 })
  const assetId = draft?.assetId
  const rule = draft?.rule
  useEffect(() => {
    if (!rule || !assetId) {
      identity.current = { id: "", revision: 0 }
      return
    }
    if (!validRule(rule)) return
    if (
      !isAdvanced(rule) &&
      !["marketEvent", "calendar"].includes(
        conditionType(leaves(rule)[0].operator)
      )
    )
      return
    const input = encodeRule(rule)
    const id = (identity.current.id ||= crypto.randomUUID())
    const revision = ++identity.current.revision
    let disposed = false
    let timer: ReturnType<typeof setTimeout>
    let current = -Infinity,
      event = -Infinity
    async function poll() {
      let delay = 1000
      try {
        const response = await previewAlert(
          workspaceId,
          assetId!,
          id,
          revision,
          input,
          userId
        )
        if (disposed) return
        const scope = { workspaceId, assetId: assetId!, rule: rule! }
        if (response.kind === "permission" || response.kind === "unavailable") {
          setSnapshot(undefined)
          onDenied?.()
          return
        }
        if (response.kind === "ready") {
          const { sample } = response
          const next = sample.current?.sequence ?? -Infinity
          const atEvent = sample.event?.sequence ?? -Infinity
          if (next >= current && atEvent >= event) {
            current = next
            event = atEvent
            setSnapshot({ ...scope, sample })
          }
          if (sample.event?.phase === "PENDING") delay = 200
        } else setSnapshot(scope)
      } catch {
        if (!disposed)
          setSnapshot({ workspaceId, assetId: assetId!, rule: rule! })
      }
      if (!disposed) timer = setTimeout(poll, delay)
    }
    timer = setTimeout(poll, 180)
    return () => {
      disposed = true
      clearTimeout(timer)
    }
  }, [workspaceId, assetId, rule, userId, onDenied])
  if (
    !rule ||
    snapshot?.rule !== rule ||
    snapshot.assetId !== assetId ||
    snapshot.workspaceId !== workspaceId
  )
    return {}
  return {
    preview: snapshot.sample
      ? previewFor(snapshot.sample, rule, lang)
      : undefined,
  }
}
