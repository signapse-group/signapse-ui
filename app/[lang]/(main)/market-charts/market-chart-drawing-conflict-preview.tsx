import type {
  MarketChartDrawingData,
  MarketChartDrawingTool,
} from "@/app/lib/market-charts/definitions"
import { createArrowMarkerCoordinates } from "./market-chart-drawing"
import { resolveMarketChartDrawingColor } from "./market-chart-drawing-style"

const PREVIEW_BOUNDS = { left: 6, right: 106, top: 6, bottom: 58 }
const FIBONACCI_RATIOS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]
const FIBONACCI_EXTENSION_RATIOS = [0, 0.618, 1, 1.618, 2.618]
const GANN_BOX_DIVISIONS = 8

type PreviewPoint = { x: number; y: number }
type PreviewStroke = { points: PreviewPoint[]; closed?: boolean }
type PreviewCircle = { center: PreviewPoint; radius: number }
type PreviewLabel = { point: PreviewPoint; text: string }
type PreviewGeometry = {
  strokes: PreviewStroke[]
  circles: PreviewCircle[]
  labels: PreviewLabel[]
}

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
    geometryDescription: string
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
  const geometry = createPreviewGeometry(
    data.tool,
    coordinates,
    data.style.size
  )
  const color = resolveMarketChartDrawingColor(data.style.color)
  const isArrowMarker = data.tool === "arrow-marker"
  const viewBox =
    isArrowMarker || compareTo?.tool === "arrow-marker"
      ? "-12 -12 136 88"
      : "0 0 112 64"

  return (
    <figure className="min-w-0 space-y-2">
      <svg
        aria-label={labels.geometryDescription}
        className="h-16 w-full overflow-hidden rounded-md bg-muted/50"
        role="img"
        viewBox={viewBox}
      >
        <path
          d="M 6 32 H 106 M 56 6 V 58"
          fill="none"
          opacity="0.55"
          stroke="var(--border)"
          strokeWidth="1"
        />
        {geometry.strokes.map((stroke, index) => {
          const pointList = toSvgPoints(stroke.points)

          return stroke.closed ? (
            <polygon
              key={`stroke-${index}`}
              fill={isArrowMarker ? color : "none"}
              points={pointList}
              stroke={isArrowMarker ? "none" : color}
              strokeLinejoin="round"
              strokeWidth={data.style.size}
            />
          ) : (
            <polyline
              key={`stroke-${index}`}
              fill="none"
              points={pointList}
              stroke={color}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={data.style.size}
            />
          )
        })}
        {geometry.circles.map((circle, index) => (
          <circle
            key={`circle-${index}`}
            cx={circle.center.x}
            cy={circle.center.y}
            fill="none"
            r={circle.radius}
            stroke={color}
            strokeWidth={data.style.size}
          />
        ))}
        {geometry.labels.map(({ point, text }, index) => (
          <text
            key={`label-${index}`}
            fill={color}
            fontSize="5"
            x={point.x + 2}
            y={point.y - 2}
          >
            {text}
          </text>
        ))}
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

function createPreviewGeometry(
  tool: MarketChartDrawingTool,
  points: PreviewPoint[],
  size: MarketChartDrawingData["style"]["size"]
): PreviewGeometry {
  const geometry: PreviewGeometry = { strokes: [], circles: [], labels: [] }
  const [start, end, third] = points
  const addStroke = (strokePoints: PreviewPoint[], closed = false) => {
    if (strokePoints.length > 1) {
      geometry.strokes.push({ points: strokePoints, closed })
    }
  }

  switch (tool) {
    case "horizontal-line":
      if (start) {
        addStroke([
          { x: PREVIEW_BOUNDS.left, y: start.y },
          { x: PREVIEW_BOUNDS.right, y: start.y },
        ])
      }
      break
    case "price-line":
      if (start) {
        addStroke([start, { x: PREVIEW_BOUNDS.right, y: start.y }])
      }
      break
    case "vertical-line":
      if (start) {
        addStroke([
          { x: start.x, y: PREVIEW_BOUNDS.top },
          { x: start.x, y: PREVIEW_BOUNDS.bottom },
        ])
      }
      break
    case "horizontal-ray":
      if (start) {
        addStroke([
          start,
          {
            x:
              end && start.x < end.x
                ? PREVIEW_BOUNDS.right
                : PREVIEW_BOUNDS.left,
            y: start.y,
          },
        ])
      }
      break
    case "horizontal-segment":
      if (start && end) addStroke([start, { x: end.x, y: start.y }])
      break
    case "vertical-ray":
      if (start && end) {
        addStroke([
          start,
          {
            x: start.x,
            y: start.y < end.y ? PREVIEW_BOUNDS.bottom : PREVIEW_BOUNDS.top,
          },
        ])
      }
      break
    case "vertical-segment":
      if (start && end) addStroke([start, { x: start.x, y: end.y }])
      break
    case "trend-line":
      if (start && end) addStroke(lineAcrossViewport(start, end))
      break
    case "ray":
      if (start && end) addStroke([start, rayEndpoint(start, end)])
      break
    case "segment":
      if (start && end) addStroke([start, end])
      break
    case "arrow":
      if (start && end) {
        const arrowHead = createArrowHeadCoordinates(start, end)
        addStroke([start, end])
        addStroke([arrowHead.left, end, arrowHead.right])
      }
      break
    case "arrow-marker":
      addStroke(createArrowMarkerCoordinates(start, end, size), true)
      break
    case "free-draw":
      addStroke(points)
      break
    case "price-channel-line":
    case "parallel-line":
      if (start && end) {
        const slope = getSlope(start, end)
        addStroke(parallelLine(start, slope))
        if (third) {
          addStroke(parallelLine(third, slope))
          if (tool === "price-channel-line") {
            if (slope === null) {
              addStroke([
                {
                  x: 2 * start.x - third.x,
                  y: PREVIEW_BOUNDS.top,
                },
                {
                  x: 2 * start.x - third.x,
                  y: PREVIEW_BOUNDS.bottom,
                },
              ])
            } else {
              const baseline = start.y - slope * start.x
              const offset = third.y - slope * third.x
              const extendedOffset = baseline + (baseline - offset)
              addStroke([
                {
                  x: PREVIEW_BOUNDS.left,
                  y: slope * PREVIEW_BOUNDS.left + extendedOffset,
                },
                {
                  x: PREVIEW_BOUNDS.right,
                  y: slope * PREVIEW_BOUNDS.right + extendedOffset,
                },
              ])
            }
          }
        }
      }
      break
    case "circle":
      if (start && end) {
        geometry.circles.push({
          center: start,
          radius: getDistance(start, end),
        })
      }
      break
    case "rectangle":
      if (start && end) {
        addStroke(
          [start, { x: end.x, y: start.y }, end, { x: start.x, y: end.y }],
          true
        )
      }
      break
    case "parallelogram":
      if (start && end && third) {
        addStroke(
          [
            start,
            end,
            { x: third.x + end.x - start.x, y: third.y + end.y - start.y },
            third,
          ],
          true
        )
      } else if (start && end) {
        addStroke([start, end])
      }
      break
    case "triangle":
      if (start && end && third) addStroke([start, end, third], true)
      else if (start && end) addStroke([start, end])
      break
    case "fibonacci-line":
    case "fibonacci-segment":
      if (start && end) {
        const left = tool === "fibonacci-line" ? PREVIEW_BOUNDS.left : start.x
        const right = tool === "fibonacci-line" ? PREVIEW_BOUNDS.right : end.x
        for (const ratio of FIBONACCI_RATIOS) {
          const y = interpolate(start.y, end.y, ratio)
          addStroke([
            { x: left, y },
            { x: right, y },
          ])
        }
      }
      break
    case "fibonacci-circle":
      if (start && end) {
        const radius = getDistance(start, end)
        for (const ratio of FIBONACCI_RATIOS.filter((value) => value > 0)) {
          geometry.circles.push({ center: start, radius: radius * ratio })
        }
      }
      break
    case "fibonacci-spiral":
      if (start && end) {
        const radius = getDistance(start, end)
        const startAngle = Math.atan2(end.y - start.y, end.x - start.x)
        const spiral = Array.from({ length: 48 }, (_, index) => {
          const progress = index / 47
          const angle = startAngle + progress * Math.PI * 3
          const nextRadius = radius * progress

          return {
            x: start.x + Math.cos(angle) * nextRadius,
            y: start.y + Math.sin(angle) * nextRadius,
          }
        })
        addStroke(spiral)
      }
      break
    case "fibonacci-sector":
      if (start && end) {
        const radius = getDistance(start, end)
        const angle = Math.atan2(end.y - start.y, end.x - start.x)
        for (const ratio of FIBONACCI_RATIOS) {
          const spread = (ratio - 0.5) * Math.PI
          addStroke([
            start,
            {
              x: start.x + Math.cos(angle + spread) * radius,
              y: start.y + Math.sin(angle + spread) * radius,
            },
          ])
        }
      }
      break
    case "fibonacci-extension":
      if (start && end && third) {
        const height = end.y - start.y
        const right = third.x + Math.abs(end.x - start.x)
        for (const ratio of FIBONACCI_EXTENSION_RATIOS) {
          const y = third.y + height * ratio
          addStroke([
            { x: third.x, y },
            { x: right, y },
          ])
        }
      } else if (start && end) {
        addStroke([start, end])
      }
      break
    case "gann-box":
      if (start && end) {
        const left = Math.min(start.x, end.x)
        const right = Math.max(start.x, end.x)
        const top = Math.min(start.y, end.y)
        const bottom = Math.max(start.y, end.y)
        addStroke(
          [
            { x: left, y: top },
            { x: right, y: top },
            { x: right, y: bottom },
            { x: left, y: bottom },
          ],
          true
        )
        addStroke([
          { x: left, y: bottom },
          { x: right, y: top },
        ])
        addStroke([
          { x: left, y: top },
          { x: right, y: bottom },
        ])
        for (let index = 1; index < GANN_BOX_DIVISIONS; index += 1) {
          const x = left + ((right - left) * index) / GANN_BOX_DIVISIONS
          const y = top + ((bottom - top) * index) / GANN_BOX_DIVISIONS
          addStroke([
            { x, y: top },
            { x, y: bottom },
          ])
          addStroke([
            { x: left, y },
            { x: right, y },
          ])
        }
      }
      break
    case "xabcd-pattern":
      addPattern(points, ["X", "A", "B", "C", "D"], geometry, addStroke)
      break
    case "abcd-pattern":
      addPattern(points, ["A", "B", "C", "D"], geometry, addStroke)
      break
    case "three-waves":
      addPattern(points, ["1", "2", "3", "4"], geometry, addStroke)
      break
    case "five-waves":
      addPattern(points, ["1", "2", "3", "4", "5", "6"], geometry, addStroke)
      break
    case "eight-waves":
      addPattern(
        points,
        ["1", "2", "3", "4", "5", "6", "7", "8", "9"],
        geometry,
        addStroke
      )
      break
    case "any-waves":
      addPattern(points, ["1", "2", "3", "4", "5", "N"], geometry, addStroke)
      break
    default:
      return assertNever(tool)
  }

  return geometry
}

function addPattern(
  points: PreviewPoint[],
  labels: string[],
  geometry: PreviewGeometry,
  addStroke: (points: PreviewPoint[], closed?: boolean) => void
) {
  addStroke(points)
  points.forEach((point, index) => {
    const label = labels[index]
    if (label) geometry.labels.push({ point, text: label })
  })
}

function lineAcrossViewport(start: PreviewPoint, end: PreviewPoint) {
  if (start.x === end.x) {
    return [
      { x: start.x, y: PREVIEW_BOUNDS.top },
      { x: start.x, y: PREVIEW_BOUNDS.bottom },
    ]
  }

  const slope = getSlope(start, end) ?? 0
  return [
    {
      x: PREVIEW_BOUNDS.left,
      y: start.y + slope * (PREVIEW_BOUNDS.left - start.x),
    },
    {
      x: PREVIEW_BOUNDS.right,
      y: start.y + slope * (PREVIEW_BOUNDS.right - start.x),
    },
  ]
}

function parallelLine(point: PreviewPoint, slope: number | null) {
  if (slope === null) {
    return [
      { x: point.x, y: PREVIEW_BOUNDS.top },
      { x: point.x, y: PREVIEW_BOUNDS.bottom },
    ]
  }

  return [
    {
      x: PREVIEW_BOUNDS.left,
      y: point.y + slope * (PREVIEW_BOUNDS.left - point.x),
    },
    {
      x: PREVIEW_BOUNDS.right,
      y: point.y + slope * (PREVIEW_BOUNDS.right - point.x),
    },
  ]
}

function getSlope(start: PreviewPoint, end: PreviewPoint) {
  return end.x === start.x ? null : (end.y - start.y) / (end.x - start.x)
}

function rayEndpoint(start: PreviewPoint, through: PreviewPoint): PreviewPoint {
  if (start.x === through.x && start.y !== through.y) {
    return {
      x: start.x,
      y: start.y < through.y ? PREVIEW_BOUNDS.bottom : PREVIEW_BOUNDS.top,
    }
  }

  const x = start.x > through.x ? PREVIEW_BOUNDS.left : PREVIEW_BOUNDS.right
  const slope = getSlope(start, through)
  return { x, y: start.y + (slope ?? 0) * (x - start.x) }
}

function createArrowHeadCoordinates(start: PreviewPoint, end: PreviewPoint) {
  const angle = Math.atan2(end.y - start.y, end.x - start.x)
  const arrowLength = 10
  const spread = Math.PI / 7

  return {
    left: {
      x: end.x - arrowLength * Math.cos(angle - spread),
      y: end.y - arrowLength * Math.sin(angle - spread),
    },
    right: {
      x: end.x - arrowLength * Math.cos(angle + spread),
      y: end.y - arrowLength * Math.sin(angle + spread),
    },
  }
}

function getDistance(start: PreviewPoint, end: PreviewPoint) {
  return Math.hypot(end.x - start.x, end.y - start.y)
}

function interpolate(start: number, end: number, ratio: number) {
  return start + (end - start) * ratio
}

function toSvgPoints(points: PreviewPoint[]) {
  return points.map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ")
}

function assertNever(value: never): never {
  throw new Error(`Unsupported drawing tool: ${value}`)
}
