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
  userId?: number
  field?: string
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
  const [dismissed, setDismissed] = useState<{
    draftId: string
    revision: number
    sequence: number
  }>()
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
    const scope = { userId, workspaceId, assetId, rule }
    function unavailable(old?: Snapshot) {
      return old &&
        old.rule === scope.rule &&
        old.assetId === scope.assetId &&
        old.userId === userId &&
        old.workspaceId === workspaceId &&
        old.sample?.errors.length
        ? old
        : scope
    }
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
        if (response.kind === "permission" || response.kind === "unavailable") {
          setSnapshot(undefined)
          onDenied?.()
          return
        }
        if (response.kind === "ready") {
          const { sample } = response
          const next = sample.current?.sequence ?? -Infinity
          const atEvent = sample.event?.sequence ?? -Infinity
          if (
            next >= current &&
            (atEvent >= event || (!sample.event && next > event))
          ) {
            current = next
            event = Math.max(event, atEvent)
            setSnapshot({ ...scope, sample })
          }
          if (sample.event?.phase === "PENDING") delay = 200
        } else if (response.kind === "INVALID_FIELD") {
          setSnapshot({ ...scope, field: response.field })
          return
        } else setSnapshot(unavailable)
      } catch {
        if (!disposed) setSnapshot(unavailable)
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
    snapshot.userId !== userId ||
    snapshot.assetId !== assetId ||
    snapshot.workspaceId !== workspaceId
  )
    return {
      checking:
        !!rule &&
        isAdvanced(rule) &&
        validRule(rule) &&
        leaves(rule).some((x) =>
          ["calendar", "marketEvent"].includes(conditionType(x.operator))
        ),
    }
  const { sample, field } = snapshot
  const event = sample?.event
  const follow =
    sample &&
    event &&
    dismissed?.draftId === sample.draftId &&
    dismissed.revision === sample.revision &&
    event.sequence <= dismissed.sequence
  return {
    field,
    followLive:
      sample && event && sample.current
        ? () =>
            setDismissed({
              draftId: sample.draftId,
              revision: sample.revision,
              sequence: event.sequence,
            })
        : undefined,
    preview: sample
      ? previewFor(
          follow ? { ...sample, event: undefined } : sample,
          rule,
          lang
        )
      : undefined,
  }
}
