"use client"

import { Send } from "lucide-react"
import { useLocalization } from "@/app/lib/i18n/provider"
import type { SignalEngineTarget } from "@/app/lib/signal-engine/definitions"
import { LocalizedLink } from "@/components/localized-link"
import { Button } from "@/components/ui/button"

export type TargetState = "loading" | "ready" | "error"
export function SignalTargetInfo({
  target,
  state,
  onRetry,
}: {
  target: SignalEngineTarget | null
  state: TargetState
  onRetry: () => void
}) {
  const t = useLocalization().dictionary.marketCharts.signalEngine
  return (
    <div
      className="flex flex-wrap items-center gap-1 text-muted-foreground"
      role="status"
    >
      <Send aria-hidden="true" className="size-3.5 shrink-0" />
      {state === "loading" ? (
        t.destinationLoading
      ) : state === "error" ? (
        <>
          {t.destinationError}{" "}
          <Button type="button" variant="link" size="xs" onClick={onRetry}>
            {t.retryTarget}
          </Button>
        </>
      ) : target?.destination ? (
        `Telegram · ${target.destination.name}`
      ) : (
        <>
          {t.destinationUnavailable}{" "}
          <LocalizedLink className="underline" href="/telegram">
            {t.configureTelegram}
          </LocalizedLink>
          <Button type="button" variant="link" size="xs" onClick={onRetry}>
            {t.retryTarget}
          </Button>
        </>
      )}
    </div>
  )
}
