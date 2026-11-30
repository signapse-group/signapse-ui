"use client"

import { Eye, X } from "lucide-react"

import { useLocalization } from "@/app/lib/i18n/provider"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

type PreviewLocale = "en" | "vi"

function getPreviewLocale(
  languageIsoCode: string | undefined,
  fallback: PreviewLocale
): PreviewLocale {
  const language = languageIsoCode?.toLowerCase()

  if (language?.startsWith("vi")) return "vi"
  if (language?.startsWith("en")) return "en"
  return fallback
}

export function TelegramSignalEnginePreview({
  languageIsoCode,
  languageLabel,
  destinationLabel,
}: {
  languageIsoCode?: string
  languageLabel: string
  destinationLabel: string
}) {
  const { dictionary, locale } = useLocalization()
  const copy = dictionary.telegram.signalEnginePreview
  const previewLocale = getPreviewLocale(languageIsoCode, locale)
  const samples = copy.samples[previewLocale]

  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="signal-engine-preview-trigger"
          />
        }
      >
        <Eye data-icon="inline-start" aria-hidden="true" />
        {copy.button}
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-[32.5rem]"
      >
        <DialogHeader className="pe-8">
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>
            {destinationLabel} · {languageLabel}
            <span className="sr-only">. {copy.description}</span>
          </DialogDescription>
        </DialogHeader>
        <DialogClose
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="absolute end-2 top-2"
              aria-label={dictionary.common.close}
            />
          }
        >
          <X aria-hidden="true" />
        </DialogClose>
        <div className="grid gap-3" lang={previewLocale}>
          <SignalEngineMessageSample sample={samples.buy} direction="buy" />
          <SignalEngineMessageSample sample={samples.sell} direction="sell" />
        </div>
      </DialogContent>
    </Dialog>
  )
}

function SignalEngineMessageSample({
  sample,
  direction,
}: {
  sample: {
    header: string
    fields: readonly { label: string; value: string }[]
  }
  direction: "buy" | "sell"
}) {
  return (
    <Card size="sm" className="gap-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <span
            className={
              direction === "buy"
                ? "size-2 shrink-0 rounded-full bg-positive-action"
                : "size-2 shrink-0 rounded-full bg-destructive"
            }
            aria-hidden="true"
          />
          {sample.header}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-1">
          {sample.fields.map((field) => (
            <div key={field.label} className="min-w-0 text-sm">
              <dt className="inline">{field.label}:</dt>{" "}
              <dd className="inline">{field.value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  )
}
