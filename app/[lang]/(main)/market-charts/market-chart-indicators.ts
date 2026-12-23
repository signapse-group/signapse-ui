import { preferenceStore } from "@/lib/consent"
import { z } from "zod"
import type { IndicatorStyle } from "klinecharts"

export const groups = {
  trend: ["MA", "EMA", "SMA", "BBI", "SAR", "DMI", "DMA", "TRIX", "ICHIMOKU"],
  momentum: ["RSI", "MACD", "KDJ", "AO", "BIAS", "CCI", "MTM", "ROC", "WR"],
  volatility: ["BOLL", "ATR"],
  volume: ["VOL", "OBV", "PVT", "VR", "EMV", "AVP"],
  sentiment: ["BRAR", "CR", "PSY"],
} as const
export const names = Object.values(groups).flat()
export type IndicatorName = (typeof names)[number]

// KLineChart exposes parameters on live instances only. Keep reset values in
// sync with the installed templates, including the two Signapse extensions.
export const defaults: Record<IndicatorName, number[]> = {
  MA: [5, 10, 30, 60],
  EMA: [6, 12, 20],
  SMA: [12, 2],
  BBI: [3, 6, 12, 24],
  SAR: [2, 2, 20],
  DMI: [14, 6],
  DMA: [10, 50, 10],
  TRIX: [12, 9],
  ICHIMOKU: [9, 26, 52, 26],
  RSI: [6, 12, 24],
  MACD: [12, 26, 9],
  KDJ: [9, 3, 3],
  AO: [5, 34],
  BIAS: [6, 12, 24],
  CCI: [20],
  MTM: [12, 6],
  ROC: [12, 6],
  WR: [6, 10, 14],
  BOLL: [20, 2],
  ATR: [14],
  VOL: [5, 10, 20],
  OBV: [30],
  PVT: [],
  VR: [26, 6],
  EMV: [14, 9],
  AVP: [],
  BRAR: [26],
  CR: [26, 10, 20, 40, 60],
  PSY: [12, 6],
}
export const mainPane = new Set<IndicatorName>([
  "MA",
  "EMA",
  "SMA",
  "BBI",
  "SAR",
  "BOLL",
  "AVP",
  "ICHIMOKU",
])
export const variable = new Set<IndicatorName>([
  "MA",
  "EMA",
  "BIAS",
  "VOL",
  "RSI",
  "WR",
])
export const isSignapse = (name: IndicatorName) =>
  name === "ATR" || name === "ICHIMOKU"
export function unavailable(name: IndicatorName, volume: boolean) {
  if (name === "AVP") return "missingTurnover"
  if (!volume && groups.volume.some((n) => n === name)) return "missingVolume"
  return null
}

const color = z.string().regex(/^#[0-9a-f]{6}$/i)
const config = z
  .object({
    id: z.string().uuid(),
    name: z.enum(names),
    visible: z.boolean(),
    calcParams: z.array(z.number()).max(10),
    lines: z
      .array(z.object({ color, size: z.number().int().min(1).max(5) }))
      .max(10)
      .optional(),
    colors: z.object({ upColor: color, downColor: color }).optional(),
  })
  .refine(({ name, calcParams: p }) => validParams(name, p))

export type IndicatorConfig = z.infer<typeof config>
export function validParams(name: IndicatorName, p: number[]) {
  if (
    variable.has(name)
      ? !p.length || p.length > 10
      : p.length !== defaults[name].length
  )
    return false
  if (
    !p.every(
      (v, i) =>
        v > 0 &&
        v <= 1000 &&
        (Number.isInteger(v) || (name === "BOLL" && i === 1))
    )
  )
    return false
  if (["MACD", "DMA", "AO"].includes(name)) return p[0] < p[1]
  if (name === "SAR") return p[0] <= p[2] && p[1] <= p[2] && p[2] <= 100
  if (name === "SMA") return p[1] <= p[0]
  return true
}
export function loadIndicators(key: string | null): IndicatorConfig[] {
  if (!key) return []
  try {
    const data: unknown = JSON.parse(
      preferenceStore("localStorage")?.getItem(key) ?? "[]"
    )
    const result: IndicatorConfig[] = []
    if (Array.isArray(data))
      for (const entry of data) {
        const parsed = config.safeParse(entry)
        if (
          parsed.success &&
          !result.some((item) => item.id === parsed.data.id)
        )
          result.push(parsed.data)
      }
    return result
  } catch {
    return []
  }
}

export function indicatorStyles(item: IndicatorConfig, theme: IndicatorStyle) {
  const kind = item.name === "SAR" ? "circles" : "bars"
  return {
    lines: item.lines?.length
      ? item.lines.map(({ color, size }, i) => ({
          ...theme.lines[i % theme.lines.length],
          color,
          size,
        }))
      : theme.lines,
    [kind]: item.colors ? [{ ...theme[kind][0], ...item.colors }] : theme[kind],
  }
}
