"use client"

import {
  lazy,
  Suspense,
  useCallback,
  useMemo,
  useSyncExternalStore,
} from "react"
import { hasPermission } from "@/app/lib/permissions"
import type { ScheduleFormTemplateAccess } from "./telegram-schedule-form"

const ScheduleEditor = lazy(() => import("./schedule-template-editor"))
export type ScheduleOwner = Pick<
  ScheduleFormTemplateAccess,
  "permissions" | "accountId"
>

function subscribe(notify: () => void) {
  window.addEventListener("popstate", notify)
  window.addEventListener("schedule-template-consumed", notify)
  return () => {
    window.removeEventListener("popstate", notify)
    window.removeEventListener("schedule-template-consumed", notify)
  }
}
function readSelection() {
  return new URLSearchParams(window.location.search).get("scheduleTemplate")
}

export function useScheduleAccess(owner?: ScheduleOwner) {
  const request = useSyncExternalStore(subscribe, readSelection, () => null)
  const templateAccess = useMemo<ScheduleFormTemplateAccess | undefined>(
    () =>
      owner && {
        ...owner,
        renderEditor: (editor) => (
          <Suspense fallback={null}>
            <ScheduleEditor
              key={
                editor.source.kind === "blank"
                  ? "blank"
                  : editor.source.kind + editor.source.templateId
              }
              {...owner}
              {...editor}
            />
          </Suspense>
        ),
      },
    [owner]
  )
  const id = Number(request?.split(".")[1])
  const valid =
    owner &&
    hasPermission(owner.permissions, "telegram-template:use") &&
    Number.isSafeInteger(id) &&
    id > 0 &&
    request === owner.accountId + "." + id
  const onInitialTemplateConsumed = useCallback(() => {
    if (!request || readSelection() !== request) return
    const url = new URL(window.location.href)
    url.searchParams.delete("scheduleTemplate")
    window.history.replaceState(window.history.state, "", url)
    window.dispatchEvent(new Event("schedule-template-consumed"))
  }, [request])
  return {
    templateAccess,
    initialTemplateId: valid ? id : undefined,
    onInitialTemplateConsumed,
  }
}
