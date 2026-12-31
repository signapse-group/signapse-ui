import type { Starter } from "@/app/lib/telegram/templates"
import { telegramSampleFormat as labels } from "@/app/lib/i18n/dictionaries/telegram-sample-format"
import { contentKey, legacySources } from "./ai-model"
import { record, type Block } from "./composer-value"
import { variableFor } from "./condition-model"
import { isAiVariable } from "./catalog"
import type { SampleValue, SimulationSample } from "./simulate"

type Zone = { lower: string; upper: string; timeframe: string; source: string }
type Projection = {
  direction: string
  trigger: Zone
  expected: Zone
  invalidation: Zone
}

// Local presentation input. No network or account data.
export type TemplateSample = {
  asset: string
  scenario: string
  precision: number
  analysisTime: string
  timezone: string
  priceTime: string
  eventCurrency: string | null
  variables: Record<
    string,
    {
      state: SampleValue["state"]
      raw: string | null
      en: string | null
      vi: string | null
    }
  >
  zones: Record<string, Zone[]>
  projections: Projection[]
  evidence: Record<string, string[]>
}

type Options = Record<string, Block>
type Language = keyof typeof labels
const missing: SampleValue = { state: "MISSING" }

// Sample timestamps already carry the schedule's offset. Never interpret
// the wall clock in the viewer's timezone.
function timeText(
  field: string,
  raw: string,
  options: Options,
  lang: Language
) {
  const parts =
    /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::(\d\d)(?:\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.exec(
      raw
    )
  if (!parts) return null
  const [, year, month, day, hour, minute, second = "00", offset] = parts
  const date = day + "/" + month + "/" + year
  const time = hour + ":" + minute
  if (field === "V04") {
    switch (options.pattern) {
      case "dd/MM":
        return day + "/" + month
      case "yyyy-MM-dd":
        return raw.slice(0, 10)
      case "dd MMM yyyy": {
        const short = new Intl.DateTimeFormat(lang, {
          month: "short",
          timeZone: "UTC",
        }).format(new Date(Date.UTC(Number(year), Number(month) - 1, 1)))
        return [day, short, year].join(" ")
      }
      default:
        return date
    }
  }
  if (field === "V05") {
    const seconds = options.seconds === "ON" ? ":" + second : ""
    if (options.clock !== "12H") return time + seconds
    const h = Number(hour)
    const period = lang === "vi" ? (h < 12 ? "SA" : "CH") : h < 12 ? "AM" : "PM"
    return (
      String(h % 12 || 12).padStart(2, "0") +
      ":" +
      minute +
      seconds +
      " " +
      period
    )
  }
  if (field === "V09") return (options.date === "ON" ? date + " " : "") + time
  return (
    (options.display === "TIME" ? "" : date + " ") +
    time +
    (options.timezone === "ON"
      ? " UTC" + (offset === "Z" ? "+00:00" : offset)
      : "")
  )
}

function zoneText(
  zones: Zone[],
  options: Options,
  unit: string,
  lang: Language
) {
  // The catalog supplies bands ordered by distance to their nearest edge.
  const count =
    options.selection === "NEAREST_ONE"
      ? 1
      : options.selection === "NEAREST_TWO"
        ? 2
        : zones.length
  return zones
    .slice(0, count)
    .map(({ lower, upper, timeframe, source }) => {
      const price =
        options.display === "UPPER"
          ? upper
          : options.display === "LOWER" || lower === upper
            ? lower
            : lower + "–" + upper
      const origin =
        source === "PIVOT_CLUSTER" || source === "RANGE_BOUNDARY_FALLBACK"
          ? labels[lang][source]
          : source
      return (
        price +
        unit +
        (options.timeframe === "ON"
          ? " " + timeframe.replaceAll("_", "/")
          : "") +
        (options.source === "ON" ? " " + origin : "")
      )
    })
    .join(options.layout === "LINES" ? "\n" : ", ")
}

function labelText(
  field: string,
  raw: string,
  text: string,
  display: Block,
  lang: Language
) {
  if (display === "CODE" || (field === "V10" && !display)) return raw
  const label =
    field === "V10" && (raw === "BUY" || raw === "SELL" || raw === "WAIT")
      ? labels[lang].stance[raw]
      : text
  if (display !== "ICON_LABEL") return label
  const icon = ["BUY", "BULLISH", "ABOVE_RANGE"].includes(raw)
    ? "🟢"
    : ["SELL", "BEARISH", "BELOW_RANGE", "HIGH"].includes(raw)
      ? "🔴"
      : "🟡"
  return icon + " " + label
}

function placement(
  sample: TemplateSample,
  data: Record<string, SampleValue>,
  field: string,
  options: Options,
  lang: Language
): SampleValue {
  let key = field
  if ((field === "V12" || field === "V13") && options.timeframe === "D1")
    key += ":D1"
  if (
    field === "V25" &&
    (options.direction === "BREAKS_ABOVE" ||
      options.direction === "BREAKS_BELOW")
  )
    key += ":" + options.direction
  const value = data[key] ?? missing
  if (value.state !== "AVAILABLE" || value.raw == null) return value
  const { raw } = value
  const unit = options.unit === "ON" && data.V08?.raw ? " " + data.V08.raw : ""
  const text = value.text ?? raw
  switch (field) {
    case "V01":
      return {
        ...value,
        text: options.display === "NO_SLASH" ? raw.replaceAll("/", "") : raw,
      }
    case "V03":
    case "V10":
    case "V14":
    case "V15":
    case "V16":
    case "V22":
      return {
        ...value,
        text: labelText(field, raw, text, options.display, lang),
      }
    case "V04":
    case "V05":
    case "V09":
    case "V21":
      return { ...value, text: timeText(field, raw, options, lang) ?? text }
    case "V06":
      return {
        ...value,
        text: options.display === "ZONE_NAME" ? sample.timezone : text,
      }
    case "V07": {
      // Prices are fixed-scale strings, including significant trailing zeroes.
      const [integer, fraction] = raw.split(".")
      const whole =
        options.grouping === "ON"
          ? integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
          : integer
      return {
        ...value,
        text: whole + (fraction === undefined ? "" : "." + fraction) + unit,
      }
    }
    case "V11":
      return { ...value, text: options.unit === "OFF" ? raw : text }
    case "V17":
    case "V18":
    case "V19":
      return {
        ...value,
        text: zoneText(sample.zones[field] ?? [], options, unit, lang) || text,
      }
    case "V20":
      return {
        ...value,
        text:
          text +
          (options.currency === "ON" && sample.eventCurrency
            ? " " + sample.eventCurrency
            : ""),
      }
    case "V25": {
      const list = options.layout === "LIST"
      const lines = sample.projections.flatMap(({ direction }) => {
        if (key !== field && key !== field + ":" + direction) return []
        const part = data[field + ":" + direction]
        if (part?.state !== "AVAILABLE" || !part.text) return []
        const arrow =
          options.icon === "ON"
            ? direction === "BREAKS_ABOVE"
              ? "↗ "
              : "↘ "
            : ""
        return [(list ? "• " : "") + arrow + part.text]
      })
      return { ...value, text: lines.join(list ? "\n" : "\n\n") || text }
    }
    default:
      return value
  }
}

const starterInputs = {
  quickView: "S02",
  calendar: "S08",
  keyDrivers: "S03",
  risks: "S11",
  watchPoints: "S12",
  "technical.observations": "S04",
  "asset.name": "S01",
}
const starterOutputs = new Map([
  ["overview", "V26"],
  ["drivers", "V27"],
  ["trend", "V28"],
  ["momentum", "V29"],
  ["risk", "V30"],
])

const presetSources: Record<string, string> = {
  V26: "S02",
  V27: "S03",
  V28: "S04",
  V29: "S09",
  V30: "S11",
}

// A sample for the standard field is not evidence for a custom instruction.
// A classified negative is authoritative only for an allowed source.
function illustration(
  block: Options,
  sample: TemplateSample,
  data: Record<string, SampleValue>,
  starters: readonly Starter[]
): SampleValue | undefined {
  const field = variableFor(block.field)
  const legacy = legacySources(block)
  const id =
    field && isAiVariable(field)
      ? field
      : legacy
        ? starterOutputs.get(String(block.id))
        : undefined
  const value = id ? data[id] : undefined
  if (value?.state === "FAILED") return value
  const restricted = Array.isArray(block.sources) ? block.sources : null
  const allowed =
    !restricted || legacy || !!(id && restricted.includes(presetSources[id]))
  if (allowed && (value?.state === "NO_SIGNAL" || value?.state === "NO_EVENT"))
    return value
  if (legacy) {
    // Source aliases outlive instruction edits. Only a trusted starter
    // catalog can identify the original copy in either output language.
    const original = starters.some(({ content }) => {
      const blocks = content.configuration?.blocks
      return (
        Array.isArray(blocks) &&
        blocks.some(
          (item) =>
            record(item) &&
            item.type === "AI" &&
            item.id === block.id &&
            legacySources(item) &&
            typeof item.instruction === "string" &&
            item.instruction === block.instruction
        )
      )
    })
    return original ? value : undefined
  }
  const references = Array.isArray(block.references) ? block.references : []
  if (
    restricted?.length &&
    !restricted.some(
      (key) =>
        typeof key === "string" &&
        Object.hasOwn(sample.evidence, key) &&
        sample.evidence[key].some((fact) => fact.trim())
    ) &&
    !references.some(
      (ref) =>
        typeof ref === "string" && data[ref] && data[ref].state !== "MISSING"
    )
  )
    return missing
  if (
    !allowed ||
    references.length ||
    (typeof block.instruction === "string" && block.instruction.trim())
  )
    return undefined
  return value
}

export function formatSample(
  sample: TemplateSample,
  blocks: Block[],
  language: string,
  starters: readonly Starter[] = []
): SimulationSample {
  const lang = language.toLowerCase() === "vi" ? "vi" : "en"
  const data: Record<string, SampleValue> = Object.create(null)
  const ai: Record<string, SampleValue> = Object.create(null)
  const unresolvedAi = new Set<string>()
  for (const [field, value] of Object.entries(sample.variables)) {
    data[field] = { state: value.state, raw: value.raw, text: value[lang] }
  }
  for (const [alias, source] of Object.entries(starterInputs)) {
    data[alias] = sample.evidence[source]?.some((fact) => fact.trim())
      ? { state: "AVAILABLE" }
      : missing
  }
  data.scalping = data.V29 ?? missing
  function visit(items: Block[]) {
    for (const block of items) {
      if (!record(block)) continue
      const field = variableFor(block.field)
      if (block.type === "DATA" && field && typeof block.id === "string") {
        data["@" + block.id] = placement(
          sample,
          data,
          field,
          record(block.options) ? block.options : {},
          lang
        )
      } else if (block.type === "AI") {
        const key = contentKey(block)
        if (!key) continue
        const value = illustration(block, sample, data, starters)
        if (value) {
          ai[key] = value
          unresolvedAi.delete(key)
        } else if (!Object.hasOwn(ai, key)) unresolvedAi.add(key)
      } else if (block.type === "GROUP") {
        if (Array.isArray(block.blocks)) visit(block.blocks)
        if (Array.isArray(block.branches))
          for (const branch of block.branches) {
            if (record(branch) && Array.isArray(branch.blocks))
              visit(branch.blocks)
          }
        if (Array.isArray(block.otherwise)) visit(block.otherwise)
      }
    }
  }
  visit(blocks)
  return { data, ai, unresolvedAi, defaults: { ...labels[lang].defaults } }
}
