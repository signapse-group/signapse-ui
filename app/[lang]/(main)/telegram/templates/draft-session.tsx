"use client"

import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ReactNode,
} from "react"
import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"

type Snapshot<T, Revision> = { value: T; revision: Revision }
type Write<Result> = { conflict: true } | { conflict: false; result: Result }

// The editor supplies immutable content. Only bind actions granted to the
// viewer. The integration owns revision checks and maps failures to rejections.
type Props<T, Revision> = {
  dictionary: Pick<Dictionary, "telegramDraft">
  accountKey: string
  templateKey: string
  canView: boolean
  initial: Snapshot<T, Revision>
  save?: (value: T, revision: Revision) => Promise<Write<Revision>>
  discard?: (revision: Revision) => Promise<Write<Snapshot<T, Revision>>>
  latest: () => Promise<Snapshot<T, Revision>>
  copy?: (value: T) => Promise<void>
  children: (editor: {
    value: T
    onChange: (next: T) => void
    readOnly: boolean
    isDraftSaved: boolean
    unsaved: boolean
  }) => ReactNode
}

export function TelegramDraftSession<T, Revision>(props: Props<T, Revision>) {
  if (!props.canView)
    return <p role="alert">{props.dictionary.telegramDraft.noAccess}</p>
  return (
    <Session
      key={JSON.stringify([props.accountKey, props.templateKey])}
      {...props}
    />
  )
}

function Session<T, Revision>({
  dictionary,
  initial,
  save,
  latest,
  copy,
  discard,
  children,
}: Props<T, Revision>) {
  const t = dictionary.telegramDraft
  const [draft, setDraft] = useState({ value: initial.value })
  const [saved, setSaved] = useState({ draft, revision: initial.revision })
  const [online, setOnline] = useState(true)
  const reconnects = useRef(0)
  const [pending, setPending] = useState<
    "save" | "latest" | "discard" | "copy" | null
  >(null)
  const [failed, setFailed] = useState(false)
  const [conflict, setConflict] = useState(false)
  const [confirmation, setConfirmation] = useState<"latest" | "discard" | null>(
    null
  )
  const [notice, setNotice] = useState<
    "latestFailed" | "discardFailed" | "copyFailed" | "copied" | null
  >(null)
  const dirty = saved.draft !== draft
  const [copiedDraft, setCopiedDraft] = useState<typeof draft | null>(null)
  const unsaved = dirty && !(conflict && copiedDraft === draft)
  const readOnly = !save || pending === "latest" || pending === "discard"
  const canSave = Boolean(
    save && dirty && online && !conflict && !pending && !failed
  )

  useEffect(() => {
    function connected() {
      reconnects.current++
      setOnline(true)
      setFailed(false)
    }
    function disconnected() {
      setOnline(false)
    }
    if (!navigator.onLine) disconnected()
    window.addEventListener("online", connected)
    window.addEventListener("offline", disconnected)
    return () => {
      window.removeEventListener("online", connected)
      window.removeEventListener("offline", disconnected)
    }
  }, [])

  useEffect(() => {
    if (!unsaved) return
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ""
    }
    function confirmLink(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return
      const link =
        event.target instanceof Element ? event.target.closest("a[href]") : null
      if (
        !(link instanceof HTMLAnchorElement) ||
        link.download ||
        (link.target && link.target !== "_self") ||
        link.origin !== location.origin
      )
        return
      if (
        link.pathname === location.pathname &&
        link.search === location.search
      )
        return
      if (!window.confirm(t.unsaved)) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    window.addEventListener("beforeunload", warn)
    window.addEventListener("click", confirmLink, true)
    return () => {
      window.removeEventListener("beforeunload", warn)
      window.removeEventListener("click", confirmLink, true)
    }
  }, [unsaved, t.unsaved])

  const autosave = useEffectEvent(async () => {
    if (!save || !canSave) return
    const attempt = reconnects.current
    setPending("save")
    try {
      const outcome = await save(draft.value, saved.revision)
      if (outcome.conflict) setConflict(true)
      // A later edit stays dirty but must build on this acknowledged revision.
      else setSaved({ draft, revision: outcome.result })
    } catch {
      setFailed(attempt === reconnects.current)
    } finally {
      setPending(null)
    }
  })
  useEffect(() => {
    if (!canSave) return
    const timer = window.setTimeout(() => void autosave(), 500)
    return () => window.clearTimeout(timer)
  }, [canSave, draft])

  async function replace(action: "latest" | "discard") {
    if (pending || !online) return
    setConfirmation(null)
    setPending(action)
    setNotice(null)
    try {
      let next: Snapshot<T, Revision>
      if (action === "discard") {
        if (!discard || !save || conflict) return
        const outcome = await discard(saved.revision)
        if (outcome.conflict) {
          setConflict(true)
          return
        }
        next = outcome.result
      } else {
        next = await latest()
      }
      const replacement = { value: next.value }
      setDraft(replacement)
      setSaved({ draft: replacement, revision: next.revision })
      setFailed(false)
      setConflict(false)
    } catch {
      setNotice(action === "latest" ? "latestFailed" : "discardFailed")
    } finally {
      setPending(null)
    }
  }

  async function saveCopy() {
    if (!copy || pending || !online) return
    setPending("copy")
    setNotice(null)
    try {
      await copy(draft.value)
      setCopiedDraft(draft)
      setNotice("copied")
    } catch {
      setNotice("copyFailed")
    } finally {
      setPending(null)
    }
  }
  const action = conflict ? "latest" : "discard"
  const status = conflict
    ? t.conflict
    : !save
      ? t.readOnly
      : !dirty
        ? t.saved
        : !online
          ? t.offline
          : failed
            ? t.failed
            : t.saving
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <p
          role={conflict || failed ? "alert" : "status"}
          className="text-sm text-muted-foreground"
        >
          {status}
        </p>
        {failed && online && !conflict && save && (
          <Button
            type="button"
            variant="outline"
            disabled={!!pending}
            onClick={() => setFailed(false)}
          >
            {t.retry}
          </Button>
        )}
        {copy && (
          <Button
            type="button"
            variant="outline"
            disabled={!online || !!pending}
            onClick={saveCopy}
          >
            {t.copy}
          </Button>
        )}
        {(conflict || (discard && save)) && (
          <AlertDialog
            open={confirmation === action}
            onOpenChange={(open) => setConfirmation(open ? action : null)}
          >
            <AlertDialogTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  disabled={!online || !!pending}
                />
              }
            >
              {t[action]}
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t[action]}</AlertDialogTitle>
                <AlertDialogDescription>
                  {conflict ? t.latestHint : t.discardHint}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
                <AlertDialogAction
                  disabled={!online || !!pending}
                  onClick={() => void replace(action)}
                >
                  {t[action]}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
        {notice && (
          <p
            role={notice === "copied" ? "status" : "alert"}
            className="text-sm"
          >
            {t[notice]}
          </p>
        )}
      </div>
      {children({
        value: draft.value,
        readOnly,
        isDraftSaved: !dirty && !pending && !conflict,
        unsaved,
        onChange(next) {
          if (readOnly) return
          setDraft({ value: next })
          setFailed(false)
          setNotice(null)
        },
      })}
    </>
  )
}
