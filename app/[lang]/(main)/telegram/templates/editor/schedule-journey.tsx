"use client"

import { useLayoutEffect, useState, type ReactNode } from "react"
import { useLocalization } from "@/app/lib/i18n/provider"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogHeader,
  DialogFooter,
} from "@/components/ui/dialog"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Label } from "@/components/ui/label"

export type ScheduleEditorSource =
  { kind: "blank" } | { kind: "original" | "copy"; templateId: number }

type Request = { templateId: number; shared: boolean } | null

type Props = {
  // Key by account, workspace and form instance, never just by template.
  formKey: string
  canCreate: boolean
  canUpdate: boolean
  renderForm: (props: {
    suspended: boolean
    openEditor: (request: Request) => void
  }) => ReactNode
  renderEditor: (props: {
    source: ScheduleEditorSource
    onBack: () => void
    onApplied: (appliedId: number) => void
    onOpenCopy?: (id: number) => void
  }) => ReactNode
  selectApplied: (appliedId: number) => void
}

// Keep the owner of the form mounted. Its dialog closes temporarily via
// suspended, without firing its discard/reset or submit handlers.
export function ScheduleEditorJourney(props: Props) {
  return <Journey key={props.formKey} {...props} />
}

function Journey({
  canCreate,
  canUpdate,
  renderForm,
  renderEditor,
  selectApplied,
}: Props) {
  const {
    dictionary: { telegramEditor: t },
  } = useLocalization()
  const [choice, setChoice] = useState<{
    templateId: number
    kind: "copy" | "original"
  } | null>(null)
  const [session, setSession] = useState<{
    source: ScheduleEditorSource
    lifetime: AbortController
  } | null>(null)
  const source = session?.source
  // An async confirmation can arrive after cancellation or an account switch.
  useLayoutEffect(() => () => session?.lifetime.abort(), [session])

  function begin(next: ScheduleEditorSource) {
    if (session || (next.kind === "original" ? !canUpdate : !canCreate)) return
    setChoice(null)
    setSession({ source: next, lifetime: new AbortController() })
  }

  function openEditor(request: Request) {
    if (source || choice) return
    if (!request) {
      begin({ kind: "blank" })
      return
    }
    const { templateId, shared } = request
    if (
      !Number.isSafeInteger(templateId) ||
      templateId <= 0 ||
      (!canCreate && !canUpdate)
    )
      return
    if (shared) {
      setChoice({ templateId, kind: canCreate ? "copy" : "original" })
    } else {
      begin({ templateId, kind: canUpdate ? "original" : "copy" })
    }
  }

  // A copy explicitly opened after a denied apply already exists. Do not
  // duplicate it again, and ignore late confirmations from its source.
  function openCopy(id: number) {
    if (
      !session ||
      session.lifetime.signal.aborted ||
      !canCreate ||
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      (session.source.kind !== "blank" && id === session.source.templateId)
    )
      return
    session.lifetime.abort()
    setSession({
      source: { kind: "original", templateId: id },
      lifetime: new AbortController(),
    })
  }

  function finish(appliedId?: number) {
    if (!source || session.lifetime.signal.aborted) return
    if (appliedId !== undefined) {
      if (!Number.isSafeInteger(appliedId) || appliedId <= 0) return
      if (source.kind === "original" && source.templateId !== appliedId) return
      if (source.kind === "copy" && source.templateId === appliedId) return
    }
    session.lifetime.abort()
    setSession(null)
    if (appliedId !== undefined) selectApplied(appliedId)
  }

  return (
    <>
      {renderForm({ suspended: !!(choice || source), openEditor })}
      {choice && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setChoice(null)
          }}
        >
          <DialogContent showCloseButton={false}>
            <DialogHeader>
              <DialogTitle>{t.sharedHeading}</DialogTitle>
              <DialogDescription>{t.sharedHelp}</DialogDescription>
            </DialogHeader>
            <RadioGroup
              aria-label={t.sharedHeading}
              value={choice.kind}
              onValueChange={(kind) => {
                if (kind === "copy" || kind === "original")
                  setChoice({ ...choice, kind })
              }}
            >
              {canCreate && (
                <Label>
                  <RadioGroupItem value="copy" />
                  {t.copy}
                </Label>
              )}
              {canUpdate && (
                <Label>
                  <RadioGroupItem value="original" />
                  {t.original}
                </Label>
              )}
            </RadioGroup>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setChoice(null)}
              >
                {t.cancel}
              </Button>
              <Button
                type="button"
                disabled={choice.kind === "copy" ? !canCreate : !canUpdate}
                onClick={() => begin(choice)}
              >
                {t.continue}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {source &&
        renderEditor({
          source,
          onBack: () => finish(),
          onApplied: finish,
          onOpenCopy: canCreate ? openCopy : undefined,
        })}
    </>
  )
}
