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
type Write<Result> = { errorCode: string } | { result: Result }

// The editor supplies immutable content. Only bind actions granted to the
// viewer. Report definitive failures by domain code, never by HTTP status.
// Reject the promise when delivery is uncertain. Compare all editable content.
type Props<T, Revision> = {
  dictionary: Pick<Dictionary, "telegramDraft">
  accountKey: string
  templateKey: string
  canView: boolean
  initial: Snapshot<T, Revision>
  sameContent: (a: T, b: T) => boolean
  save?: (value: T, revision: Revision) => Promise<Write<Revision>>
  discard?: (revision: Revision) => Promise<Write<Snapshot<T, Revision>>>
  latest: () => Promise<Snapshot<T, Revision>>
  copy?: (value: T) => Promise<void | "uncertain">
  embedded?: boolean
  children: (editor: {
    controls: ReactNode
    revision: Revision
    onCopy?: () => void
    onDiscard?: () => void
    onApplied: (snapshot: Snapshot<T, Revision>) => void
    onConflict: () => void
    value: T
    onChange: (next: T) => void
    patch: (update: (value: T) => T) => void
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
  sameContent,
  save,
  latest,
  copy,
  discard,
  embedded,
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
  const [uncertain, setUncertain] = useState<
    { sent: typeof draft } | "discard" | null
  >(null)
  const [discardFailed, setDiscardFailed] = useState(false)
  const [conflict, setConflict] = useState(false)
  const [confirmation, setConfirmation] = useState<"latest" | "discard" | null>(
    null
  )
  const [notice, setNotice] = useState<
    | "latestFailed"
    | "discardFailed"
    | "copyFailed"
    | "copyUncertain"
    | "copied"
    | "checked"
    | null
  >(null)
  const dirty = saved.draft !== draft
  const [copiedDraft, setCopiedDraft] = useState<typeof draft | null>(null)
  const unsaved = (dirty || !!uncertain) && !(conflict && copiedDraft === draft)
  const readOnly = !save || pending === "latest" || pending === "discard"
  const canSave = Boolean(
    save &&
    dirty &&
    online &&
    !conflict &&
    !pending &&
    !failed &&
    !discardFailed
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

  // Never chain another write from a read. The editor, permissions or even
  // the mounted account may have changed while the read was in flight.
  async function reconcile() {
    if (!uncertain) return
    const remote = await latest()
    if (
      uncertain !== "discard" &&
      sameContent(remote.value, uncertain.sent.value)
    ) {
      setSaved({ draft: uncertain.sent, revision: remote.revision })
    } else if (
      !Object.is(remote.revision, saved.revision) ||
      !sameContent(remote.value, saved.draft.value)
    ) {
      setConflict(true)
    }
    setUncertain(null)
  }

  const autosave = useEffectEvent(async () => {
    if (!save || !canSave) return
    const attempt = reconnects.current
    setPending("save")
    try {
      if (uncertain) {
        await reconcile()
        return
      }
      const outcome = await save(draft.value, saved.revision)
      if ("errorCode" in outcome) {
        if (outcome.errorCode === "TEMPLATE_REVISION_CONFLICT")
          setConflict(true)
        else setFailed(true)
      }
      // A later edit stays dirty but must build on this acknowledged revision.
      else setSaved({ draft, revision: outcome.result })
    } catch {
      if (!uncertain) setUncertain({ sent: draft })
      setFailed(attempt === reconnects.current)
    } finally {
      setPending(null)
    }
  })
  useEffect(() => {
    if (!canSave) return
    const timer = window.setTimeout(() => void autosave(), 500)
    return () => window.clearTimeout(timer)
  }, [canSave, draft, uncertain])

  async function checkUncertainWrite() {
    if (pending || !online || !uncertain) return
    setPending("discard")
    setNotice(null)
    try {
      await reconcile()
      setFailed(false)
      setDiscardFailed(true)
      setNotice("checked")
    } catch {
      setNotice("latestFailed")
    } finally {
      setPending(null)
    }
  }

  async function replace(action: "latest" | "discard") {
    if (pending || !online) return
    setConfirmation(null)
    setPending(action)
    setNotice(null)
    try {
      let next: Snapshot<T, Revision>
      if (action === "discard") {
        if (!discard || !save || conflict || uncertain) return
        const outcome = await discard(saved.revision)
        if ("errorCode" in outcome) {
          if (outcome.errorCode === "TEMPLATE_REVISION_CONFLICT")
            setConflict(true)
          else {
            setDiscardFailed(true)
            setNotice("discardFailed")
          }
          return
        }
        next = outcome.result
      } else {
        next = await latest()
      }
      const replacement = { value: next.value }
      setDraft(replacement)
      setSaved({ draft: replacement, revision: next.revision })
      setUncertain(null)
      setDiscardFailed(false)
      setFailed(false)
      setConflict(false)
    } catch {
      if (action === "discard") {
        if (!uncertain) setUncertain("discard")
        setDiscardFailed(true)
      }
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
      if ((await copy(draft.value)) === "uncertain") {
        setNotice("copyUncertain")
        return
      }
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
      : discardFailed && (dirty || uncertain)
        ? t.paused
        : !dirty
          ? t.saved
          : !online
            ? t.offline
            : failed
              ? t.failed
              : t.saving
  function patch(update: (value: T) => T) {
    if (readOnly) return
    setDraft((current) => ({ value: update(current.value) }))
    setDiscardFailed(false)
    setFailed(false)
    setNotice(null)
  }
  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      <p
        role={conflict || failed ? "alert" : "status"}
        className="text-sm text-muted-foreground"
      >
        {status}
      </p>
      {(failed || (discardFailed && dirty)) && online && !conflict && save && (
        <Button
          type="button"
          variant="outline"
          disabled={!!pending}
          onClick={() => {
            setFailed(false)
            setDiscardFailed(false)
            setNotice(null)
          }}
        >
          {t.retry}
        </Button>
      )}
      {copy && (!embedded || conflict) && (
        <Button
          type="button"
          variant="outline"
          disabled={!online || !!pending}
          onClick={saveCopy}
        >
          {t.copy}
        </Button>
      )}
      {uncertain && discard && save && (failed || discardFailed) && (
        <Button
          type="button"
          variant="outline"
          disabled={!online || !!pending}
          onClick={checkUncertainWrite}
        >
          {t.check}
        </Button>
      )}
      {(conflict || (!uncertain && discard && save)) && (
        <AlertDialog
          open={confirmation === action}
          onOpenChange={(open) => setConfirmation(open ? action : null)}
        >
          {(!embedded || conflict) && (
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
          )}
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
      {notice && !(notice === "checked" && conflict) && (
        <p
          role={
            notice === "copied" || notice === "checked" ? "status" : "alert"
          }
          className="text-sm"
        >
          {t[notice]}
        </p>
      )}
    </div>
  )
  return (
    <>
      {!embedded && controls}
      {children({
        controls,
        revision: saved.revision,
        onCopy: copy && online && !pending && !conflict ? saveCopy : undefined,
        onDiscard:
          discard && save && online && !pending && !uncertain && !conflict
            ? () => setConfirmation("discard")
            : undefined,
        onConflict: () => setConflict(true),
        onApplied(next) {
          const replacement = { value: next.value }
          setSaved({ draft: replacement, revision: next.revision })
          // Preserve anything entered after the confirmation was issued.
          setDraft((current) => (current === draft ? replacement : current))
          setNotice(null)
        },
        value: draft.value,
        readOnly,
        isDraftSaved: !dirty && !pending && !conflict && !uncertain,
        unsaved,
        onChange: (next) => patch(() => next),
        patch,
      })}
    </>
  )
}
