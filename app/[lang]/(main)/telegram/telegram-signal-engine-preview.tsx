"use client"

import { signalV2 } from "@/app/lib/signal-engine/v2"
import type { Ref } from "react"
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
  languageIsoCode: string | undefined
): PreviewLocale | undefined {
  const language = languageIsoCode?.trim().toLowerCase()
  return language === "vi" || language === "en" ? language : undefined
}

export function TelegramSignalEnginePreview({
  languageIsoCode,
  languageLabel,
  destinationLabel,
  triggerRef,
}: {
  languageIsoCode?: string
  languageLabel: string
  destinationLabel: string
  triggerRef?: Ref<HTMLButtonElement>
}) {
  const { dictionary } = useLocalization()
  const copy = dictionary.telegram.signalEnginePreview
  const previewLocale = getPreviewLocale(languageIsoCode)
  const samples = previewLocale ? copy.samples[previewLocale] : undefined

  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button
            ref={triggerRef}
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
            {signalV2 ? (
              <span className="block pt-1">{copy.v2Help}</span>
            ) : (
              <span className="sr-only">. {copy.description}</span>
            )}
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
        {signalV2 && previewLocale ? (
          <div className="grid gap-3" lang={previewLocale}>
            {copy.v2Samples[previewLocale].map((sample) => (
              <Card key={sample.header} size="sm" className="gap-2">
                <CardHeader>
                  <CardTitle>{sample.header}</CardTitle>
                </CardHeader>
                <CardContent className="text-sm wrap-anywhere">
                  {sample.text}
                </CardContent>
              </Card>
            ))}
          </div>
        ) : samples ? (
          <div className="grid gap-3" lang={previewLocale}>
            <SignalEngineMessageSample sample={samples.buy} direction="buy" />
            <SignalEngineMessageSample sample={samples.sell} direction="sell" />
          </div>
        ) : (
          <p role="status" className="text-sm text-muted-foreground">
            {languageIsoCode
              ? copy.languageNotSupported
              : copy.languageNotVerified}
          </p>
        )}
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
