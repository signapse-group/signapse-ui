"use client"

import { useLocalization } from "@/app/lib/i18n/provider"
import type { Starter } from "@/app/lib/telegram/templates"
import { telegramSampleFormat } from "@/app/lib/i18n/dictionaries/telegram-sample-format"
import type { Block } from "./composer-value"
import { formatSample, type TemplateSample } from "./sample-format"
import { sampleMarkup, SampleText, type Generated } from "./sample-markup"
import { samplePreview, type SamplePreviewProps } from "./sample-preview"

// The sample snapshot has price ranges, not candles. Show only supplied
// levels and keep their original precision, including trailing zeroes.
function SampleLevels({
  sample,
  locale,
}: {
  sample: TemplateSample
  locale: "en" | "vi"
}) {
  const { names } = telegramSampleFormat[locale]
  const price = sample.variables.V07
  if (price?.state !== "AVAILABLE" || !price.raw) return null
  const band = (field: "V17" | "V18") => {
    const levels = sample.zones[field]
    if (!levels?.length || sample.variables[field]?.state !== "AVAILABLE")
      return null
    return (
      <div
        className={
          field === "V18"
            ? "border-s-2 border-negative-action bg-negative-action/10 p-2"
            : "border-s-2 border-positive-action bg-positive-action/10 p-2"
        }
      >
        <div className="font-medium">{names[field]}</div>
        {levels.map(({ lower, upper, timeframe }, i) => (
          <div className="flex flex-wrap justify-between gap-x-1" key={i}>
            <span>
              {lower}–{upper}
            </span>
            <span className="text-muted-foreground">{timeframe}</span>
          </div>
        ))}
      </div>
    )
  }
  return (
    <figure className="grid w-48 max-w-full gap-2 rounded-lg border bg-card p-2 text-xs tabular-nums">
      <figcaption className="font-semibold">{sample.asset}</figcaption>
      {band("V18")}
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span>{names.V07}</span>
        <strong>{price.raw}</strong>
      </div>
      {band("V17")}
    </figure>
  )
}

type Props = Pick<
  SamplePreviewProps,
  | "selection"
  | "onSelect"
  | "loading"
  | "denied"
  | "error"
  | "onRetry"
  | "footer"
> & {
  generated?: Generated
  samples: readonly TemplateSample[]
  starters?: readonly Starter[]
  language: string | null
  blocks: Block[]
  includeChart?: boolean
}

export function useSampleMessage({
  samples,
  generated,
  starters,
  blocks,
  language,
  includeChart = true,
  ...props
}: Props) {
  const {
    dictionary: { telegramIllustration: t },
  } = useLocalization()
  if (props.denied || props.error || props.loading) return samplePreview(props)
  const locale = language?.trim().toLowerCase()
  if (locale !== "vi" && locale !== "en")
    return samplePreview({
      ...props,
      body: <p role="status">{locale ? t.language : t.chooseLanguage}</p>,
    })
  const { asset, scenario } = props.selection
  const sample = samples.find(
    (item) => item.asset === asset && item.scenario === scenario
  )
  if (!sample) return samplePreview({ ...props, error: true })
  const input = formatSample(sample, blocks, locale, starters)
  const { runs, length, reason, pending } = sampleMarkup(
    blocks,
    input,
    telegramSampleFormat[locale].ai,
    generated
  )
  if (reason === "INVALID_DOCUMENT")
    return samplePreview({ ...props, body: <p role="alert">{t.incomplete}</p> })
  if (reason === "GENERATION_FAILED")
    return samplePreview({ ...props, failed: true })
  const showChart =
    generated &&
    generated.chartRequested === includeChart &&
    generated.response.decision === "PUBLISH"
      ? generated.response.includeChart
      : includeChart
  const skipped = reason === "NO_VISIBLE_MARKET_CONTENT" && !pending
  return samplePreview({
    ...props,
    length,
    skipped,
    image:
      showChart && !skipped && reason === "MARKET_CONTENT" ? (
        <SampleLevels sample={sample} locale={locale} />
      ) : undefined,
    time: runs.length ? sample.analysisTime.slice(11, 16) : undefined,
    body: runs.length ? (
      <SampleText runs={runs} language={locale} />
    ) : undefined,
    footer: pending ? (
      <>
        <p role="status" className="text-xs text-muted-foreground">
          {t.pending}
        </p>
        {props.footer}
      </>
    ) : (
      props.footer
    ),
  })
}
