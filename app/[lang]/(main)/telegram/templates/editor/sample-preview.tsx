"use client"

import type { ReactNode } from "react"
import { ChevronDown } from "lucide-react"
import { useLocalization } from "@/app/lib/i18n/provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Preview, type TemplateEditorProps } from "./template-editor"

export type SampleSelection = { asset: string; scenario: string }
export const defaultSampleSelection: SampleSelection = {
  asset: "XAU/USD",
  scenario: "FULL",
}
const assets = ["XAU/USD", "BTC/USDT", "EUR/USD", "WTI"]

export type SamplePreviewProps = {
  selection: SampleSelection
  onSelect: (next: SampleSelection) => void
  body?: ReactNode
  image?: ReactNode
  time?: string
  footer?: ReactNode
  length?: number
  loading?: boolean
  error?: boolean
  denied?: boolean
  skipped?: boolean
  failed?: boolean
  onRetry?: () => void
}

type Controls = Pick<SamplePreviewProps, "selection" | "onSelect">

function AssetPicker({ selection, onSelect }: Controls) {
  const {
    dictionary: { telegramPreview: t },
  } = useLocalization()
  return (
    <Select
      value={selection.asset}
      onValueChange={(asset) => {
        if (asset && assets.includes(asset)) onSelect({ ...selection, asset })
      }}
    >
      <SelectTrigger aria-label={t.asset}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {assets.map((asset) => (
          <SelectItem key={asset} value={asset}>
            {asset}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function SampleControls({ selection, onSelect }: Controls) {
  const {
    dictionary: { telegramPreview: t, telegramEditor },
  } = useLocalization()
  const scenarios = Object.entries(t.scenarios)
  const selected = scenarios.find(([value]) => value === selection.scenario)
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge variant="info">{t.sample}</Badge>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button type="button" variant="outline" />}
        >
          {telegramEditor.advanced}
          <ChevronDown aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-64 max-w-[calc(100vw-2rem)]">
          <DropdownMenuRadioGroup
            aria-label={t.scenario}
            value={selection.scenario}
            onValueChange={(scenario) => onSelect({ ...selection, scenario })}
          >
            {scenarios.map(([value, label]) => (
              <DropdownMenuRadioItem key={value} value={value} closeOnClick>
                {label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {selected && selection.scenario !== defaultSampleSelection.scenario && (
        <span role="status" className="text-xs text-muted-foreground">
          {selected[1]}
        </span>
      )}
    </div>
  )
}

function SampleBody({
  denied,
  loading,
  error,
  onRetry,
  skipped,
  failed,
  image,
  body,
  time,
}: SamplePreviewProps) {
  const {
    dictionary: { telegramPreview: t, common },
  } = useLocalization()
  if (denied) return <p role="alert">{t.denied}</p>
  if (loading) return <p role="status">{t.loading}</p>
  if (error)
    return (
      <div role="alert" className="flex flex-wrap items-center gap-2">
        {t.error}
        {onRetry && (
          <Button type="button" variant="outline" onClick={onRetry}>
            {common.retry}
          </Button>
        )}
      </div>
    )
  if (failed) return <p role="alert">{t.failed}</p>
  const notice = skipped && <p role="status">{t.skipped}</p>
  if (skipped && !body) return notice
  return (
    <div className="grid min-w-0 gap-1.5">
      {notice}
      {!skipped && image}
      <article className="min-w-0 rounded-xl rounded-bl-sm border bg-card p-4 text-sm text-card-foreground">
        {body}
        {!skipped && time && (
          <p className="mt-1 text-end text-xs text-muted-foreground">{time}</p>
        )}
      </article>
    </div>
  )
}

// Use the same slots for a library preview and the editor's preview tab.
export function samplePreview(
  props: SamplePreviewProps
): TemplateEditorProps["preview"] {
  const { selection, onSelect, denied, loading, error, failed, skipped } = props
  if (denied) return { body: <SampleBody {...props} /> }
  return {
    asset: <AssetPicker selection={selection} onSelect={onSelect} />,
    controls: <SampleControls selection={selection} onSelect={onSelect} />,
    body: <SampleBody {...props} />,
    length:
      loading || error
        ? undefined
        : failed
          ? 0
          : (props.length ?? (skipped ? 0 : undefined)),
    footer: loading || error ? undefined : props.footer,
  }
}

export function SamplePreview(props: SamplePreviewProps) {
  return <Preview preview={samplePreview(props)} />
}
