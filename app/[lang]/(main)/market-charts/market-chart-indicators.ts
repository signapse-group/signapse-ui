import { preferenceStore } from "@/lib/consent"
import type { IndicatorStyle } from "klinecharts"
import {
  indicatorSchema,
  type IndicatorConfig,
} from "@/app/lib/market-charts/indicators"
export * from "@/app/lib/market-charts/indicators"
export function hasStoredIndicators(key: string | null) {
  if (!key) return false
  try {
    const raw = preferenceStore("localStorage")?.getItem(key)
    if (!raw) return false
    const items: unknown = JSON.parse(raw)
    return (
      Array.isArray(items) &&
      (items.length === 0 ||
        items.some((item) => indicatorSchema.safeParse(item).success))
    )
  } catch {
    return false
  }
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
        const parsed = indicatorSchema.safeParse(entry)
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
