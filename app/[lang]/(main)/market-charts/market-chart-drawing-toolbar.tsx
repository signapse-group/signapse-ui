"use client"

import { useRef, useState, type ComponentType, type SVGProps } from "react"
import {
  ArrowUpRight,
  Boxes,
  ChartNoAxesCombined,
  ChartNoAxesGantt,
  ChartSpline,
  Circle,
  CircleDot,
  Eraser,
  Eye,
  EyeOff,
  GitBranch,
  Lock,
  Magnet,
  Minus,
  MoveDiagonal,
  MoveHorizontal,
  MoveVertical,
  Navigation,
  Orbit,
  PencilLine,
  Route,
  Rows3,
  Shapes,
  Slash,
  Spline,
  Square,
  Trash2,
  Triangle,
  Unlock,
  Workflow,
} from "lucide-react"

import { useLocalization } from "@/app/lib/i18n/provider"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { AlertDialogContentInOverlay } from "@/components/ui/alert-dialog-content-in-overlay"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { DropdownMenuContentInOverlay as DropdownMenuContent } from "@/components/ui/dropdown-menu-content-in-overlay"
import { Separator } from "@/components/ui/separator"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"
import type { MarketChartDrawingClearResult } from "./market-chart-drawing-persistence"

import {
  MARKET_CHART_DRAWING_PALETTES,
  MARKET_CHART_DRAWING_PALETTE_TOOLS,
  getMarketChartDrawingToolPalette,
  type MarketChartDrawingPalette,
  type MarketChartDrawingState,
  type MarketChartDrawingTool,
} from "./market-chart-drawing"

type DrawingToolIcon = ComponentType<SVGProps<SVGSVGElement>>
type DrawingStateToggleValue = "magnet" | "locked" | "visible"

const DRAWING_TOOL_ICONS: Record<MarketChartDrawingTool, DrawingToolIcon> = {
  "horizontal-line": MoveHorizontal,
  "horizontal-ray": MoveHorizontal,
  "horizontal-segment": Minus,
  "vertical-line": MoveVertical,
  "vertical-ray": MoveVertical,
  "vertical-segment": MoveVertical,
  "trend-line": Slash,
  ray: Spline,
  segment: MoveDiagonal,
  arrow: ArrowUpRight,
  "arrow-marker": Navigation,
  "free-draw": PencilLine,
  "price-line": ChartNoAxesCombined,
  "price-channel-line": ChartNoAxesCombined,
  "parallel-line": ChartSpline,
  circle: Circle,
  rectangle: Square,
  parallelogram: Shapes,
  triangle: Triangle,
  "fibonacci-line": Rows3,
  "fibonacci-segment": Rows3,
  "fibonacci-circle": CircleDot,
  "fibonacci-spiral": Orbit,
  "fibonacci-sector": ChartNoAxesGantt,
  "fibonacci-extension": ChartSpline,
  "gann-box": Boxes,
  "xabcd-pattern": Workflow,
  "abcd-pattern": GitBranch,
  "three-waves": Route,
  "five-waves": Route,
  "eight-waves": Route,
  "any-waves": Route,
}

const DRAWING_PALETTE_ICONS: Record<
  MarketChartDrawingPalette,
  DrawingToolIcon
> = {
  line: Slash,
  channel: ChartNoAxesCombined,
  shape: Circle,
  fibonacci: Rows3,
  pattern: Workflow,
}

function getDrawingStateToggleValues(
  state: MarketChartDrawingState
): DrawingStateToggleValue[] {
  return [
    state.isMagnetEnabled ? "magnet" : null,
    state.isLocked ? "locked" : null,
    state.isVisible ? "visible" : null,
  ].filter((value): value is DrawingStateToggleValue => value !== null)
}

interface MarketChartDrawingToolbarProps {
  watchAlerts?: React.ReactNode
  onReviewClear?: () => void
  disabled: boolean
  clearRevision: number | null
  clearAllDisabled?: boolean
  clearAllBusy?: boolean
  clearAllError?: string | null
  clearConflict?: boolean
  clearNeedsReload?: boolean
  state: MarketChartDrawingState
  onClearAll: (
    expectedRevision: number
  ) => Promise<MarketChartDrawingClearResult>
  onRetryClearReload: () => Promise<number | null>
  onDeleteSelected: () => void
  onStateChange: (state: Partial<MarketChartDrawingState>) => void
  onToolChange: (tool: MarketChartDrawingTool | null) => void
}

export function MarketChartDrawingToolbar({
  watchAlerts,
  onReviewClear,
  disabled,
  clearRevision,
  clearAllDisabled = false,
  clearAllBusy = false,
  clearAllError = null,
  clearConflict = false,
  clearNeedsReload = false,
  state,
  onClearAll,
  onRetryClearReload,
  onDeleteSelected,
  onStateChange,
  onToolChange,
}: MarketChartDrawingToolbarProps) {
  const { dictionary } = useLocalization()
  const labels = dictionary.marketCharts.drawings
  const [clearAllOpen, setClearAllOpen] = useState(false)
  const clearRevisionRef = useRef<number | null>(null)
  const [isClearing, setIsClearing] = useState(false)
  const [clearFeedback, setClearFeedback] = useState<string | null>(null)

  async function handleClearAll() {
    if (isClearing || clearAllBusy) return

    setIsClearing(true)
    setClearFeedback(null)
    try {
      const expectedRevision = clearRevisionRef.current
      if (expectedRevision === null) {
        setClearFeedback(labels.loadError)
        return
      }

      const result = await onClearAll(expectedRevision)
      if (result.status === "saved") {
        setClearAllOpen(false)
        return
      }
      if (result.status === "conflict") {
        if (result.revision !== undefined) {
          clearRevisionRef.current = result.revision
        }
        return
      }
      setClearFeedback(result.error || labels.clearError)
    } catch {
      setClearFeedback(labels.clearError)
    } finally {
      setIsClearing(false)
    }
  }

  async function handleRetryClearReload() {
    if (isClearing) return

    setIsClearing(true)
    setClearFeedback(null)
    try {
      const revision = await onRetryClearReload()
      if (revision !== null) clearRevisionRef.current = revision
    } catch {
      setClearFeedback(labels.loadError)
    } finally {
      setIsClearing(false)
    }
  }

  return (
    <div
      className={cn(
        "flex shrink-0 flex-col items-center gap-1 overflow-y-auto border-r bg-card p-1",
        disabled ? "pointer-events-none opacity-50" : null
      )}
      aria-label={labels.toolbarLabel}
      onClick={(event) => event.stopPropagation()}
    >
      <div
        className="flex flex-col items-center gap-1"
        aria-label={labels.toolsLabel}
      >
        {MARKET_CHART_DRAWING_PALETTES.map((palette) => {
          const selectedTool = state.selectedTools[palette]
          const selectedToolIsActive = state.activeTool
            ? getMarketChartDrawingToolPalette(state.activeTool) === palette
            : false
          const TriggerIcon =
            DRAWING_TOOL_ICONS[selectedTool] ?? DRAWING_PALETTE_ICONS[palette]

          return (
            <DropdownMenu key={palette}>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant={selectedToolIsActive ? "secondary" : "ghost"}
                    size="icon-sm"
                    disabled={disabled}
                    aria-label={`${labels.palettes[palette]}: ${labels.tools[selectedTool]}`}
                    aria-pressed={selectedToolIsActive}
                  />
                }
              >
                <TriggerIcon aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent side="right" align="start" className="w-56">
                <DropdownMenuGroup>
                  {MARKET_CHART_DRAWING_PALETTE_TOOLS[palette].map((tool) => {
                    const Icon = DRAWING_TOOL_ICONS[tool]

                    return (
                      <DropdownMenuItem
                        key={tool}
                        onClick={() => {
                          onToolChange(tool)
                        }}
                      >
                        <Icon />
                        {labels.tools[tool]}
                      </DropdownMenuItem>
                    )
                  })}
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          )
        })}
      </div>

      <Separator />
      <ToggleGroup
        multiple
        orientation="vertical"
        size="sm"
        spacing={1}
        value={getDrawingStateToggleValues(state)}
        aria-label={labels.stateControlsLabel}
        onValueChange={(values) => {
          const nextValues = new Set(values)

          onStateChange({
            isLocked: nextValues.has("locked"),
            isMagnetEnabled: nextValues.has("magnet"),
            isVisible: nextValues.has("visible"),
          })
        }}
      >
        <ToggleGroupItem
          value="magnet"
          className="size-7 p-0"
          disabled={disabled}
          aria-label={labels.magnet}
        >
          <Magnet aria-hidden="true" />
        </ToggleGroupItem>

        <ToggleGroupItem
          value="locked"
          className="size-7 p-0"
          disabled={disabled}
          aria-label={state.isLocked ? labels.unlock : labels.lock}
        >
          {state.isLocked ? (
            <Lock aria-hidden="true" />
          ) : (
            <Unlock aria-hidden="true" />
          )}
        </ToggleGroupItem>

        <ToggleGroupItem
          value="visible"
          className="size-7 p-0"
          disabled={disabled}
          aria-label={state.isVisible ? labels.hide : labels.show}
        >
          {state.isVisible ? (
            <Eye aria-hidden="true" />
          ) : (
            <EyeOff aria-hidden="true" />
          )}
        </ToggleGroupItem>
      </ToggleGroup>

      <Separator />
      {watchAlerts}
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={disabled || !state.hasSelectedDrawing}
        aria-label={labels.deleteSelected}
        onClick={onDeleteSelected}
      >
        <Eraser aria-hidden="true" />
      </Button>

      <AlertDialog
        open={clearAllOpen}
        onOpenChange={(open) => {
          if (!isClearing && !clearAllBusy) {
            if (open) clearRevisionRef.current = clearRevision
            setClearAllOpen(open)
          }
        }}
      >
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={disabled || clearAllDisabled}
          aria-label={labels.clearAll}
          onClick={() => {
            if (onReviewClear) return onReviewClear()
            clearRevisionRef.current = clearRevision
            setClearFeedback(null)
            setClearAllOpen(true)
          }}
        >
          <Trash2 aria-hidden="true" />
        </Button>
        <AlertDialogContentInOverlay className="max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {clearConflict ? labels.clearConflictTitle : labels.clearAllTitle}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {clearConflict
                ? labels.clearConflictDescription
                : labels.clearAllDescription}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {clearFeedback || clearAllError ? (
            <div role="alert" className="text-sm text-destructive">
              {clearFeedback || clearAllError}
            </div>
          ) : null}
          {clearNeedsReload ? (
            <Button
              type="button"
              variant="outline"
              disabled={isClearing || clearAllBusy}
              onClick={() => void handleRetryClearReload()}
            >
              {labels.retry}
            </Button>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isClearing || clearAllBusy}>
              {labels.cancel}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={
                isClearing ||
                clearAllBusy ||
                clearAllDisabled ||
                clearNeedsReload
              }
              onClick={(event) => {
                event.preventDefault()
                void handleClearAll()
              }}
            >
              {labels.clearAllConfirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContentInOverlay>
      </AlertDialog>
    </div>
  )
}
