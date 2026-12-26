import type { Chart, TooltipFeatureStyle } from "klinecharts"
import type { MarketChartThemePalette } from "../market-chart-theme"

export const createAlertFeatureId = "create-price-alert"

export function syncAlertCrosshair(
  chart: Chart,
  enabled: boolean,
  palette: Pick<
    MarketChartThemePalette,
    "axis" | "crosshairBackground" | "crosshairText"
  >
) {
  const features = chart.getStyles().crosshair.horizontal.features
  const index = features.findIndex(({ id }) => id === createAlertFeatureId)
  if (!enabled && index < 0) return

  // KLineChart 10.1 merges arrays by index. An empty array alone won't
  // remove the previous hit target when a draft or drawing tool opens.
  if (index >= 0) features.splice(index, 1)
  const next: TooltipFeatureStyle[] = [...features]
  if (enabled) {
    next.push({
      id: createAlertFeatureId,
      position: "right",
      type: "icon_font",
      content: { family: "Arial, sans-serif", code: "+" },
      size: 16,
      marginRight: 4,
      marginLeft: 0,
      marginTop: 0,
      marginBottom: 0,
      paddingLeft: 4.5,
      paddingTop: 2,
      paddingRight: 4.5,
      paddingBottom: 0,
      borderRadius: 4,
      color: palette.crosshairText,
      backgroundColor: palette.axis,
      activeColor: palette.crosshairText,
      activeBackgroundColor: palette.crosshairBackground,
    })
  }
  chart.setStyles({ crosshair: { horizontal: { features: next } } })
}
