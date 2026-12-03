import type { MarketChartDrawingData } from "@/app/lib/market-charts/definitions"
import { resolveMarketChartDrawingColor } from "./market-chart-drawing-style"

const PREVIEW_BOUNDS = { left: 6, right: 106, top: 6, bottom: 58 }

export function MarketChartDrawingConflictPreview({
  compareTo = null,
  data,
  labels,
}: {
  compareTo?: MarketChartDrawingData | null
  data: MarketChartDrawingData
  labels: {
    anchorCount: string
    color: string
    size: string
    tool: string
  }
}) {
  const comparisonPoints = [...data.points, ...(compareTo?.points ?? [])]
  const minTimestamp = Math.min(
    ...comparisonPoints.map((point) => point.timestamp)
  )
  const maxTimestamp = Math.max(
    ...comparisonPoints.map((point) => point.timestamp)
  )
  const minPrice = Math.min(...comparisonPoints.map((point) => point.price))
  const maxPrice = Math.max(...comparisonPoints.map((point) => point.price))
  const coordinates = data.points.map((point) => ({
    x:
      PREVIEW_BOUNDS.left +
      (maxTimestamp === minTimestamp
        ? 0.5
        : (point.timestamp - minTimestamp) / (maxTimestamp - minTimestamp)) *
        (PREVIEW_BOUNDS.right - PREVIEW_BOUNDS.left),
    y:
      PREVIEW_BOUNDS.top +
      (maxPrice === minPrice
        ? 0.5
        : (maxPrice - point.price) / (maxPrice - minPrice)) *
        (PREVIEW_BOUNDS.bottom - PREVIEW_BOUNDS.top),
  }))
  const firstPoint = coordinates[0]
  const lineCoordinates =
    coordinates.length > 1
      ? coordinates
      : firstPoint &&
          (data.tool.startsWith("horizontal-") || data.tool === "price-line")
        ? [
            { x: PREVIEW_BOUNDS.left, y: firstPoint.y },
            { x: PREVIEW_BOUNDS.right, y: firstPoint.y },
          ]
        : firstPoint && data.tool.startsWith("vertical-")
          ? [
              { x: firstPoint.x, y: PREVIEW_BOUNDS.top },
              { x: firstPoint.x, y: PREVIEW_BOUNDS.bottom },
            ]
          : []
  const color = resolveMarketChartDrawingColor(data.style.color)

  return (
    <figure className="min-w-0 space-y-2">
      <svg
        aria-hidden="true"
        className="h-16 w-full rounded-md bg-muted/50"
        viewBox="0 0 112 64"
      >
        <path
          d="M 6 32 H 106 M 56 6 V 58"
          fill="none"
          opacity="0.55"
          stroke="var(--border)"
          strokeWidth="1"
        />
        {lineCoordinates.length > 1 ? (
          <polyline
            fill="none"
            points={lineCoordinates
              .map((point) => `${point.x.toFixed(2)},${point.y.toFixed(2)}`)
              .join(" ")}
            stroke={color}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={data.style.size}
          />
        ) : null}
        {coordinates.map((point, index) =>
          coordinates.length <= 10 ||
          index === 0 ||
          index === coordinates.length - 1 ? (
            <circle
              key={`${data.points[index]?.timestamp}-${index}`}
              cx={point.x}
              cy={point.y}
              fill={color}
              r="2"
              stroke="var(--background)"
              strokeWidth="1"
            />
          ) : null
        )}
      </svg>
      <figcaption className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <span className="font-medium">{labels.tool}</span>
        <span className="text-muted-foreground">{labels.anchorCount}</span>
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="size-2 rounded-full"
            style={{ backgroundColor: color }}
          />
          <span>{labels.color}</span>
        </span>
        <span className="text-muted-foreground">{labels.size}</span>
      </figcaption>
    </figure>
  )
}
