"use client"

import { useLayoutEffect, useRef, useState } from "react"
import { Check, TriangleAlert } from "lucide-react"
import { useLocalization } from "@/app/lib/i18n/provider"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

export type ApplyIssue = {
  target: string
  message: string
  severity: "error" | "warning"
}
export type ApplyFailure =
  | { kind: "invalid"; issues: ApplyIssue[] }
  | { kind: "denied" | "stale" | "failed" }
type Applied = { kind: "applied"; accept?: () => void }
export type ApplyCheck =
  | ApplyFailure
  | {
      kind: "ready"
      schedules: number
      workspaces: number
      warnings: ApplyIssue[]
      // Bound to the saved version and scope that were just checked.
      confirm: () => Promise<ApplyFailure | Applied>
    }
export type ApplyProps = {
  saved: boolean
  draftKey: string
  validate?: (signal: AbortSignal) => Promise<ApplyCheck>
  onIssues?: (issues: ApplyIssue[]) => void
  onFocus?: (target: string) => void
  onCopy?: () => void
  onLibrary?: () => void
  onCreateSchedule?: () => void
  onReturnToSchedule?: () => void
  previewLength?: number
}

export function TemplateLengthNotice({ length }: { length: number }) {
  const {
    dictionary: { telegramApply: t },
    formatMessage,
    formatNumber,
  } = useLocalization()
  if (length < 3200) return null
  return (
    <p role="status" className="flex items-start gap-2 text-sm">
      <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
      {length > 4000
        ? formatMessage(t.over, { count: formatNumber(length - 4000) })
        : t.near}
    </p>
  )
}

type Review = ApplyCheck | Applied | { kind: "checking" | "applying" }

export function TemplateApply(props: ApplyProps) {
  const {
    dictionary: { telegramApply: t },
  } = useLocalization()
  if (!props.saved || !props.validate)
    return (
      <Button
        type="button"
        disabled
        title={props.saved ? undefined : t.unsaved}
      >
        <Check aria-hidden />
        {t.apply}
      </Button>
    )
  return (
    <ApplyDialog key={props.draftKey} {...props} validate={props.validate} />
  )
}

function ApplyDialog({
  validate,
  onIssues,
  onFocus,
  onCopy,
  onLibrary,
  onCreateSchedule,
  onReturnToSchedule,
  previewLength,
}: ApplyProps & { validate: (signal: AbortSignal) => Promise<ApplyCheck> }) {
  const {
    dictionary: { telegramApply: t, telegramDraft: d },
    formatNumber,
    formatMessage,
  } = useLocalization()
  const [open, setOpen] = useState(false)
  const [review, setReview] = useState<Review>({ kind: "checking" })
  const generation = useRef(0)
  const reviewLifetime = useRef<AbortController | null>(null)
  const afterClose = useRef<(() => void) | undefined>(undefined)
  useLayoutEffect(
    () => () => {
      generation.current++
      reviewLifetime.current?.abort()
    },
    []
  )

  function close(action?: () => void) {
    generation.current++
    reviewLifetime.current?.abort()
    // Updating the draft revision remounts this dialog. Commit it after
    // the user has chosen where to go, before handing off to the next view.
    afterClose.current =
      review.kind === "applied"
        ? () => {
            review.accept?.()
            action?.()
          }
        : action
    setOpen(false)
  }

  async function run(confirm?: () => Promise<ApplyFailure | Applied>) {
    const request = ++generation.current
    setReview({ kind: confirm ? "applying" : "checking" })
    let result: ApplyCheck | Applied
    try {
      if (confirm) result = await confirm()
      else {
        reviewLifetime.current?.abort()
        reviewLifetime.current = new AbortController()
        result = await validate(reviewLifetime.current.signal)
      }
    } catch {
      result = { kind: "failed" }
    }
    if (request !== generation.current) return
    if (result.kind === "ready") {
      if (result.warnings.some((issue) => issue.severity === "error")) {
        result = { kind: "invalid", issues: result.warnings }
      } else if (
        ![result.schedules, result.workspaces].every(
          (n) => Number.isSafeInteger(n) && n >= 0
        )
      ) {
        result = { kind: "failed" }
      }
    }
    setReview(result)
    onIssues?.(
      result.kind === "invalid"
        ? result.issues
        : result.kind === "ready"
          ? result.warnings
          : []
    )
    if (result.kind === "applied" && onReturnToSchedule) {
      result.accept?.()
      close()
      onReturnToSchedule()
    }
  }

  const issues =
    review.kind === "invalid"
      ? review.issues
      : review.kind === "ready"
        ? review.warnings
        : []
  const applying = review.kind === "applying"
  const applied = review.kind === "applied"
  const description =
    review.kind === "ready"
      ? formatMessage(t.impact, {
          schedules: formatNumber(review.schedules),
          workspaces: formatNumber(review.workspaces),
        })
      : review.kind === "applied"
        ? t.effect
        : t[review.kind]
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setOpen(true)
          void run()
        } else if (!applying && open) close()
      }}
      onOpenChangeComplete={(next) => {
        if (!next) {
          const action = afterClose.current
          afterClose.current = undefined
          action?.()
        }
      }}
    >
      <DialogTrigger render={<Button type="button" />}>
        <Check aria-hidden />
        {t.apply}
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle>{applied ? t.applied : t.review}</DialogTitle>
          <DialogDescription aria-live="polite">
            {description}
          </DialogDescription>
        </DialogHeader>
        {review.kind === "ready" && <p>{t.effect}</p>}
        {(["error", "warning"] as const).map((severity) => {
          const matches = issues.filter((item) => item.severity === severity)
          const length =
            severity === "warning" &&
            previewLength !== undefined &&
            previewLength >= 3200 &&
            (review.kind === "ready" || review.kind === "invalid")
          if (!matches.length && !length) return null
          return (
            <section key={severity} className="grid min-w-0 gap-2">
              <h3 className="font-medium">
                {severity === "error" ? t.errors : t.warnings}
              </h3>
              {length && <TemplateLengthNotice length={previewLength} />}
              {matches.length > 0 && (
                <ul className="grid gap-2 [overflow-wrap:anywhere]">
                  {matches.map((issue, index) => (
                    <li key={index}>
                      {onFocus && issue.target ? (
                        <Button
                          type="button"
                          variant="link"
                          className="h-auto max-w-full justify-start p-0 text-left whitespace-normal"
                          onClick={() => close(() => onFocus(issue.target))}
                        >
                          {issue.message}
                        </Button>
                      ) : (
                        issue.message
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )
        })}
        <DialogFooter className="flex-wrap">
          {!applying && (
            <DialogClose render={<Button type="button" variant="outline" />}>
              {applied ? t.edit : d.cancel}
            </DialogClose>
          )}
          {review.kind === "ready" && (
            <Button type="button" onClick={() => void run(review.confirm)}>
              {t.apply}
            </Button>
          )}
          {(review.kind === "stale" || review.kind === "failed") && (
            <Button type="button" onClick={() => void run()}>
              {t.retry}
            </Button>
          )}
          {review.kind === "denied" && onCopy && (
            <Button type="button" onClick={() => close(onCopy)}>
              {d.copy}
            </Button>
          )}
          {applied && onLibrary && (
            <Button
              type="button"
              variant="outline"
              onClick={() => close(onLibrary)}
            >
              {t.library}
            </Button>
          )}
          {applied && onCreateSchedule && (
            <Button type="button" onClick={() => close(onCreateSchedule)}>
              {t.schedule}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
