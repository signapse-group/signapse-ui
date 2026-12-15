import { RefreshCw } from "lucide-react"

import { Button } from "@/components/ui/button"

interface MarketChartDrawingErrorsProps {
  loadError: string | null
  notSavedLabel: string
  retryLabel: string
  saveError: string | null
  onRetryLoad: () => void
  onRetrySave: () => void
}

export function MarketChartDrawingErrors({
  loadError,
  notSavedLabel,
  retryLabel,
  saveError,
  onRetryLoad,
  onRetrySave,
}: MarketChartDrawingErrorsProps) {
  if (!loadError && !saveError) return null

  return (
    <div role="alert" className="flex w-full flex-col items-end gap-2">
      {loadError ? (
        <div className="flex max-w-full flex-wrap items-center gap-2 rounded-lg border border-destructive/30 bg-background/95 p-2 text-sm shadow">
          <span>{loadError}</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onRetryLoad}
          >
            <RefreshCw data-icon="inline-start" />
            {retryLabel}
          </Button>
        </div>
      ) : null}
      {saveError ? (
        <div className="flex max-w-full flex-wrap items-center gap-2 rounded-lg border border-destructive/30 bg-background/95 p-2 text-sm shadow">
          <span className="font-medium">{notSavedLabel}</span>
          <span>{saveError}</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onRetrySave}
          >
            <RefreshCw data-icon="inline-start" />
            {retryLabel}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
