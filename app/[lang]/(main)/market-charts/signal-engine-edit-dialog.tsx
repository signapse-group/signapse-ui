"use client"

import { useRef, useState, type FormEvent } from "react"
import { Check, X } from "lucide-react"

import { useLocalization } from "@/app/lib/i18n/provider"
import {
  isReadableSignalPrice,
  type SignalEngineAssessment,
  type SignalEngineTarget,
} from "@/app/lib/signal-engine/definitions"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { useOverlayPortalContainer } from "@/components/ui/overlay-portal-container"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  createSignalDraft,
  isSignalDraftDirty,
  type SignalDraft,
  type SignalDraftSnapshot,
} from "./signal-engine-edit"
import { SignalTargetInfo, type TargetState } from "./signal-engine-target"

type Errors = Partial<Record<keyof SignalDraft, string>>

export function SignalEngineEditDialog({
  draft,
  setDraft,
  latest,
  target,
  targetState,
  onRetryTarget,
  pending,
  feedback,
  onSend,
  triggerRef,
}: {
  draft: SignalDraftSnapshot | null
  setDraft: (value: SignalDraftSnapshot | null) => void
  latest: SignalEngineAssessment | null
  target: SignalEngineTarget | null
  targetState: TargetState
  onRetryTarget: () => void
  pending: boolean
  feedback: string | null
  onSend: (draft: SignalDraftSnapshot) => void
  triggerRef: React.RefObject<HTMLButtonElement | null>
}) {
  const { dictionary, locale, formatNumber, formatDateTime } = useLocalization()
  const t = dictionary.marketCharts.signalEngine
  const [errors, setErrors] = useState<Errors>({})
  const [discard, setDiscard] = useState<"close" | "latest" | null>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const portalContainer = useOverlayPortalContainer()
  if (!draft) return null

  const scenario =
    draft.direction === "BUY"
      ? draft.assessment.pair.buy
      : draft.assessment.pair.sell
  const newVersion = latest && latest.id !== draft.assessment.id
  const formatPrice = (value: number) =>
    formatNumber(value, { maximumFractionDigits: 20 })
  function update<K extends keyof SignalDraft>(key: K, value: SignalDraft[K]) {
    if (!draft) return
    setDraft({ ...draft, values: { ...draft.values, [key]: value } })
    setErrors((previous) => ({ ...previous, [key]: undefined }))
  }
  function closeOrSwitch(action: "close" | "latest") {
    if (pending || !draft) return
    if (isSignalDraftDirty(draft)) {
      setDiscard(action)
      return
    }
    applyAction(action)
  }
  function applyAction(action: "close" | "latest") {
    if (!draft) return
    setErrors({})
    setDiscard(null)
    if (action === "latest" && latest)
      setDraft(createSignalDraft(latest, draft.direction, formatPrice))
    else setDraft(null)
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft || pending || targetState !== "ready" || !target?.destination)
      return
    const next: Errors = {}
    const keys: (keyof SignalDraft)[] = [
      "lowerPrice",
      "upperPrice",
      "stopLoss",
      "takeProfit",
    ]
    if (draft.values.mode === "WATCH_ZONE")
      keys.splice(2, 0, "confirmation", "priceLimit")
    for (const key of keys) {
      const value = draft.values[key]
      if (!value.trim()) next[key] = t.required
      else if (key === "confirmation" && value.length > 2000)
        next[key] = t.confirmationTooLong
      else if (key !== "confirmation" && !isReadableSignalPrice(value, locale))
        next[key] = t.invalidPrice
    }
    setErrors(next)
    const first = keys.find((key) => next[key])
    if (first) {
      document.getElementById(`signal-edit-${first}`)?.focus()
      return
    }
    onSend(draft)
  }
  function priceField(
    key: "lowerPrice" | "upperPrice" | "priceLimit" | "stopLoss" | "takeProfit",
    label: string
  ) {
    const id = `signal-edit-${key}`
    return (
      <Field data-invalid={Boolean(errors[key])}>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <Input
          id={id}
          inputMode="decimal"
          value={draft!.values[key]}
          placeholder={t.pricePlaceholder}
          disabled={pending}
          aria-required="true"
          aria-invalid={Boolean(errors[key])}
          aria-describedby={errors[key] ? `${id}-error` : undefined}
          onChange={(event) => update(key, event.target.value)}
        />
        <FieldError id={`${id}-error`}>{errors[key]}</FieldError>
      </Field>
    )
  }

  return (
    <>
      <Dialog
        open
        onOpenChange={(open, details) => {
          if (!open) {
            details.cancel()
            closeOrSwitch("close")
          }
        }}
      >
        <DialogContent
          showCloseButton={false}
          portalContainer={portalContainer}
          initialFocus={closeRef}
          finalFocus={() => triggerRef.current ?? false}
          className="grid max-h-[min(90vh,48rem)] min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden sm:max-w-lg"
        >
          <DialogHeader className="pe-8">
            <DialogTitle>
              {draft.direction === "BUY" ? t.editBuy : t.editSell}
            </DialogTitle>
            <DialogDescription>
              {t.editDescription}{" "}
              {draft.assessment.pair.snapshotIdentity.symbol} ·{" "}
              {draft.assessment.timeframe} ·{" "}
              <span
                className={
                  draft.direction === "BUY"
                    ? "font-medium text-(color:--badge-success-fg)"
                    : "font-medium text-destructive"
                }
              >
                {scenario.score}/100
              </span>{" "}
              · {t.scoredAt} {formatDateTime(draft.assessment.scoredAt)}
            </DialogDescription>
            <Button
              ref={closeRef}
              type="button"
              variant="ghost"
              size="icon-sm"
              className="absolute top-2 right-2"
              aria-label={dictionary.common.close}
              disabled={pending}
              onClick={() => closeOrSwitch("close")}
            >
              <X />
            </Button>
          </DialogHeader>
          <form
            id="signal-engine-edit-form"
            onSubmit={submit}
            className="min-h-0 overflow-y-auto p-1"
          >
            <FieldGroup className="gap-4">
              {newVersion ? (
                <div role="status" className="rounded-md border p-2 text-sm">
                  {t.newAssessment}{" "}
                  <Button
                    type="button"
                    variant="link"
                    disabled={pending}
                    onClick={() => closeOrSwitch("latest")}
                  >
                    {t.useLatest}
                  </Button>
                </div>
              ) : null}
              <Field>
                <FieldLabel id="signal-edit-mode-label">
                  {t.condition}
                </FieldLabel>
                <ToggleGroup
                  multiple={false}
                  variant="outline"
                  spacing={0}
                  value={[draft.values.mode]}
                  aria-labelledby="signal-edit-mode-label"
                  className="w-full items-stretch"
                  onValueChange={(values) => {
                    const mode = values[0]
                    if (mode === "ENTRY_ZONE" || mode === "WATCH_ZONE")
                      update("mode", mode)
                  }}
                >
                  <ToggleGroupItem
                    className="h-auto min-h-8 min-w-0 flex-1 py-1 whitespace-normal"
                    value="ENTRY_ZONE"
                    disabled={pending}
                  >
                    {draft.values.mode === "ENTRY_ZONE" ? (
                      <Check aria-hidden="true" data-icon="inline-start" />
                    ) : null}
                    {t.onTouch}
                  </ToggleGroupItem>
                  <ToggleGroupItem
                    className="h-auto min-h-8 min-w-0 flex-1 py-1 whitespace-normal"
                    value="WATCH_ZONE"
                    disabled={pending}
                  >
                    {draft.values.mode === "WATCH_ZONE" ? (
                      <Check aria-hidden="true" data-icon="inline-start" />
                    ) : null}
                    {t.waitConfirmation}
                  </ToggleGroupItem>
                </ToggleGroup>
              </Field>
              <p className="text-xs text-muted-foreground">
                {t.fieldsRequired}
              </p>
              <div className="grid gap-4 min-[480px]:grid-cols-2">
                {priceField(
                  "lowerPrice",
                  draft.values.mode === "ENTRY_ZONE"
                    ? t.entryLow
                    : t.observationLow
                )}
                {priceField(
                  "upperPrice",
                  draft.values.mode === "ENTRY_ZONE"
                    ? t.entryHigh
                    : t.observationHigh
                )}
              </div>
              {draft.values.mode === "WATCH_ZONE" ? (
                <>
                  <Field data-invalid={Boolean(errors.confirmation)}>
                    <FieldLabel htmlFor="signal-edit-confirmation">
                      {t.confirmationRule}
                    </FieldLabel>
                    <Textarea
                      id="signal-edit-confirmation"
                      value={draft.values.confirmation}
                      placeholder={t.confirmationPlaceholder}
                      disabled={pending}
                      aria-required="true"
                      aria-invalid={Boolean(errors.confirmation)}
                      aria-describedby={
                        errors.confirmation
                          ? "signal-edit-confirmation-error"
                          : undefined
                      }
                      onChange={(event) =>
                        update("confirmation", event.target.value)
                      }
                    />
                    <FieldError id="signal-edit-confirmation-error">
                      {errors.confirmation}
                    </FieldError>
                  </Field>
                  {priceField(
                    "priceLimit",
                    draft.direction === "BUY" ? t.buyLimit : t.sellLimit
                  )}
                </>
              ) : null}
              <div className="grid gap-4 min-[480px]:grid-cols-2">
                {priceField("stopLoss", "SL")}
                {priceField("takeProfit", "TP")}
              </div>
              {feedback ? (
                <p role="alert" className="text-sm">
                  {feedback}
                </p>
              ) : null}
            </FieldGroup>
          </form>
          <DialogFooter className="flex-col items-start sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1 text-xs">
              <SignalTargetInfo
                target={target}
                state={targetState}
                onRetry={onRetryTarget}
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              onClick={() => closeOrSwitch("close")}
            >
              {dictionary.common.cancel}
            </Button>
            <Button
              form="signal-engine-edit-form"
              type="submit"
              disabled={
                pending || targetState !== "ready" || !target?.destination
              }
            >
              {pending ? <Spinner data-icon="inline-start" /> : null}
              {t.send}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AlertDialog
        open={discard !== null}
        onOpenChange={(open) => {
          if (!open) setDiscard(null)
        }}
      >
        <AlertDialogContent size="sm" portalContainer={portalContainer}>
          <AlertDialogHeader>
            <AlertDialogTitle>{t.discardTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {t.discardDescription}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.keepEditing}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (discard) applyAction(discard)
              }}
            >
              {t.discard}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
