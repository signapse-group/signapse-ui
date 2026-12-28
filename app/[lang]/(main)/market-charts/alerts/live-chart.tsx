import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { createPortal } from "react-dom"
import type { Chart } from "klinecharts"
import type { AppLocale } from "@/app/lib/i18n/config"
import type { AlertRow } from "./manager/model"
import {
  type Rule,
  type PickTarget,
  setPickedPrice,
  leaves,
  validRule,
} from "./conditions"
import { copy } from "./conditions/copy"
import { AlertPriceBand, priceMarks } from "./chart-alerts"
import { createAlertFeatureId } from "./crosshair"
import { alertCopy } from "./copy"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export interface ChartAlerts {
  lang: AppLocale
  rows: AlertRow[]
  selected: string | null
  draft?: AlertRow
  pick?: PickTarget
  create?: (price: string) => void
  focus: (row: AlertRow) => void
  remove?: (row: AlertRow) => void
  edit?: (row: AlertRow) => void
  commit?: (row: AlertRow, rule: Rule) => void
  change: (rule: Rule) => void
  cancelPick: () => void
}

const paneId = "candle_pane"
export function priceAt(chart: Chart, y: number, precision: number) {
  const result = chart.convertFromPixel([{ y }], { paneId })
  const point = Array.isArray(result) ? result[0] : result
  return typeof point?.value === "number" && Number.isFinite(point.value)
    ? point.value.toFixed(precision)
    : undefined
}

export function shiftZone(
  rule: Rule,
  id: string,
  delta: number,
  precision: number
) {
  const item = leaves(rule).find((x) => x.id === id)
  if (
    !item ||
    ![item.lower, item.upper].every((value) => /^\d*\.?\d+$/.test(value)) ||
    !Number.isFinite(delta) ||
    Math.abs(delta) >= 1e21
  )
    return rule
  // Round only the shared translation. Manual bounds can be finer than a chart tick.
  const scale = Math.max(
    precision,
    ...[item.lower, item.upper].map((value) => value.split(".")[1]?.length ?? 0)
  )
  const units = (value: string) => {
    const [whole, fraction = ""] = value.split(".")
    return BigInt(whole + fraction.padEnd(scale, "0"))
  }
  const offset = units(delta.toFixed(precision))
  for (const field of ["lower", "upper"] as const) {
    const value = units(item[field]) + offset
    const digits = value
      .toString()
      .replace("-", "")
      .padStart(scale + 1, "0")
    rule = setPickedPrice(
      rule,
      { id, field },
      (value < BigInt(0) ? "-" : "") +
        (scale ? digits.slice(0, -scale) + "." + digits.slice(-scale) : digits)
    )
  }
  return rule
}

export function LiveChartAlerts({
  pane,
  chart,
  alerts,
  precision,
  ready,
  drawingSelected,
}: {
  pane: HTMLElement
  chart: Chart
  alerts: ChartAlerts
  precision: number
  ready: () => boolean
  drawingSelected?: () => boolean
}) {
  // The picker is remounted on entry and exit. Cancel discards this local preview.
  const [preview, setPreview] = useState<Rule>()
  const { lang, pick, selected } = alerts
  const draft =
    alerts.draft && pick && preview
      ? { ...alerts.draft, rule: preview }
      : alerts.draft
  const moveMark = pick ? setPreview : alerts.change
  const latest = useRef({ alerts, ready, draft })
  useLayoutEffect(() => {
    latest.current = { alerts, ready, draft }
  })

  const [positions, setPositions] = useState<number[]>([])
  const axis = chart.getDom?.(paneId, "yAxis")
  const [drag, setDrag] = useState<{
    pointer: number
    row: AlertRow
    start: number
    price: number
    next?: Rule
  }>()
  const cancelDrag = () => setDrag(undefined)
  const rows = draft ? [draft] : alerts.rows
  if (
    drag &&
    !draft &&
    (!alerts.commit ||
      selected !== drag.row.id ||
      !rows.some(
        (row) => row.id === selected && row.version === drag.row.version
      ))
  ) {
    setDrag(undefined)
  }
  const marks = rows.flatMap((row) =>
    priceMarks(drag?.next && drag.row.id === row.id ? drag.next : row.rule).map(
      (mark) => ({ ...mark, row })
    )
  )
  const overlay = useRef<HTMLDivElement>(null)
  const [anchor, setAnchor] = useState<string>()
  function selectMark(row: AlertRow, id: string) {
    setAnchor(id)
    alerts.focus(row)
  }
  const selectAt = useEffectEvent((y: number) => {
    if (draft || pick || drag || !ready() || drawingSelected?.()) return
    // Let the chart handle drawing hits and pans before considering price bands.
    const hit = marks.findIndex((_, i) => Math.abs(y - positions[i]) <= 5)
    const mark =
      hit >= 0
        ? marks[hit]
        : marks.find(
            ({ row, target }, i) =>
              target.field === "lower" &&
              marks.some(
                (other, j) =>
                  other.row === row &&
                  other.target.id === target.id &&
                  other.target.field === "upper" &&
                  y >= Math.min(positions[i], positions[j]) &&
                  y <= Math.max(positions[i], positions[j])
              )
          )
    if (!mark) return
    pane
      .closest<HTMLElement>('[role="application"]')
      ?.focus({ preventScroll: true })
    selectMark(mark.row, mark.target.id)
  })
  const onDelete = useEffectEvent((e: KeyboardEvent) => {
    if (
      e.key !== "Delete" ||
      e.defaultPrevented ||
      e.repeat ||
      e.isComposing ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.shiftKey ||
      draft ||
      pick ||
      drag ||
      !ready() ||
      drawingSelected?.() ||
      !alerts.edit ||
      !alerts.commit ||
      !alerts.remove ||
      !(e.target instanceof HTMLElement) ||
      document.activeElement !== e.target ||
      (e.target !== e.currentTarget &&
        (!overlay.current?.contains(e.target) ||
          e.target.closest<HTMLElement>("[data-alert-id]")?.dataset.alertId !==
            selected)) ||
      e.target.closest(
        'input,textarea,select,[contenteditable],[role="textbox"]'
      ) ||
      document.querySelector(
        'dialog[open],[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"]'
      )
    )
      return
    const row = marks.find((m) => m.row.id === selected)?.row
    if (!row || row.status === "expired") return
    e.preventDefault()
    alerts.remove(row)
  })
  const selectedMarks = marks.filter(
    (m) => m.row.id === selected && m.target.field !== "upper"
  )
  const actions =
    selectedMarks.find((m) => m.target.id === anchor) ?? selectedMarks[0]
  const values = marks.map((mark) => mark.price).join(",")
  // KLineChart also rescales the Y axis on ticks and manual axis drags.
  useEffect(() => {
    if (!values) return
    const points = values.split(",").map((value) => ({ value: Number(value) }))
    let frame = 0,
      previous: number[] = []
    function project() {
      const result = chart.convertToPixel(points, { paneId })
      const pixels = Array.isArray(result) ? result : [result]
      if (
        pixels.length !== previous.length ||
        pixels.some((p, i) => !Object.is(p.y ?? NaN, previous[i]))
      ) {
        previous = pixels.map((p) => p.y ?? NaN)
        setPositions(previous)
      }
      frame = requestAnimationFrame(project)
    }
    frame = requestAnimationFrame(project)
    return () => cancelAnimationFrame(frame)
  }, [chart, values])
  useEffect(() => {
    let press: { x: number; y: number; id: number } | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    let selectionFrame = 0
    let touchUntil = 0
    function clear() {
      clearTimeout(timer)
      press = undefined
    }
    function open(y: number) {
      const { alerts, ready, draft } = latest.current
      if (!ready() || y < 0 || y > pane.clientHeight) return
      const price = priceAt(chart, y, precision)
      if (price === undefined) return
      if (alerts.pick && draft)
        alerts.change(setPickedPrice(draft.rule, alerts.pick, price))
      else if (!alerts.draft && Number(price) > 0) alerts.create?.(price)
    }
    function down(e: PointerEvent) {
      cancelAnimationFrame(selectionFrame)
      clear()
      if (
        e.isPrimary === false ||
        e.button !== 0 ||
        (e.target instanceof Element && e.target.closest("button"))
      )
        return
      press = { id: e.pointerId, x: e.clientX, y: e.clientY }
      if (e.pointerType === "touch") {
        touchUntil = Date.now() + 1200
        if (!latest.current.alerts.pick)
          timer = setTimeout(() => {
            clear()
            open(e.clientY - pane.getBoundingClientRect().top)
          }, 550)
      }
    }
    function move(e: PointerEvent) {
      if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6)
        clear()
    }
    function up(e: PointerEvent) {
      move(e)
      if (press && press.id === e.pointerId) {
        const y = e.clientY - pane.getBoundingClientRect().top
        if (latest.current.alerts.pick) open(y)
        // KLineChart consumes touchend without a click. Wait for drawing selection.
        else selectionFrame = requestAnimationFrame(() => selectAt(y))
      }
      clear()
    }
    function menu(e: MouseEvent) {
      if (
        !latest.current.alerts.create ||
        latest.current.alerts.draft ||
        (e.target instanceof Element && e.target.closest("button"))
      )
        return
      e.preventDefault()
      if (Date.now() > touchUntil)
        open(e.clientY - pane.getBoundingClientRect().top)
    }
    function createFromCrosshair(value: unknown) {
      const { feature, crosshair } =
        (value as {
          feature?: { id?: string }
          crosshair?: { paneId?: string; y?: number }
        }) ?? {}
      if (
        feature?.id !== createAlertFeatureId ||
        crosshair?.paneId !== paneId ||
        typeof crosshair.y !== "number" ||
        !Number.isFinite(crosshair.y) ||
        latest.current.alerts.draft ||
        !latest.current.alerts.create
      )
        return
      clear()
      open(crosshair.y)
    }
    chart.subscribeAction("onCrosshairFeatureClick", createFromCrosshair)
    const region = pane.closest<HTMLElement>('[role="application"]')
    region?.addEventListener("keydown", onDelete)
    pane.addEventListener("pointerdown", down)
    pane.addEventListener("pointermove", move)
    pane.addEventListener("pointerup", up)
    pane.addEventListener("pointercancel", clear)
    pane.addEventListener("pointerleave", clear)
    pane.addEventListener("contextmenu", menu)
    return () => {
      clear()
      chart.unsubscribeAction("onCrosshairFeatureClick", createFromCrosshair)
      region?.removeEventListener("keydown", onDelete)
      cancelAnimationFrame(selectionFrame)
      pane.removeEventListener("pointerdown", down)
      pane.removeEventListener("pointermove", move)
      pane.removeEventListener("pointerup", up)
      pane.removeEventListener("pointercancel", clear)
      pane.removeEventListener("pointerleave", clear)
      pane.removeEventListener("contextmenu", menu)
    }
  }, [chart, pane, precision])
  const t = alertCopy(lang)
  return (
    <div
      ref={overlay}
      className="@container-size/plot pointer-events-none absolute inset-0 z-10 overflow-hidden"
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      {marks.map(({ row, target }, i) => {
        const y = positions[i]
        if (!Number.isFinite(y)) return null
        const pair = marks.findIndex(
          (m) =>
            m.row === row &&
            m.target.id === target.id &&
            m.target.field === "upper"
        )
        const zone =
          target.field === "lower" &&
          pair >= 0 &&
          Number.isFinite(positions[pair])
        const top = zone ? Math.min(y, positions[pair]) : y
        const bottom = zone ? Math.max(y, positions[pair]) : undefined
        const key = row.id + "-" + target.id + "-" + target.field
        const selectedRow = !draft && selected === row.id
        const editable =
          selectedRow && row.status !== "expired" && !!alerts.commit
        const level = target.field === "price"
        const color = level
          ? "text-(color:--badge-warning-fg)"
          : "text-(color:--badge-info-fg)"
        function handle(whole: boolean) {
          const label = whole ? row.name : copy[lang][target.field]
          const title = whole ? t("dragZone") : t("dragPrice") + " · " + label
          function adjust(rule: Rule) {
            if (draft) moveMark(rule)
            else if (validRule(rule)) alerts.commit?.(row, rule)
          }
          return (
            <button
              type="button"
              aria-label={label}
              title={title}
              className={cn(
                "pointer-events-auto absolute z-20 flex size-7 -translate-1/2 cursor-ns-resize touch-none items-center justify-center rounded-full focus-visible:ring-2 focus-visible:ring-ring",
                draft
                  ? "left-1/2"
                  : "left-[min(85%,calc(100%-44px))] @min-[640px]/plot:left-[58%]",
                color
              )}
              style={{
                top: whole ? (y + positions[pair]) / 2 : y,
                // Keep all three targets reachable when a zone is narrower than the hit area.
                marginLeft:
                  level || whole ? 0 : target.field === "lower" ? 28 : -28,
              }}
              onPointerDown={(e) => {
                if (e.button !== 0 || e.isPrimary === false || !ready()) return
                const start = priceAt(
                  chart,
                  e.clientY - pane.getBoundingClientRect().top,
                  precision
                )
                if (start === undefined) return
                e.currentTarget.setPointerCapture(e.pointerId)
                setDrag({
                  pointer: e.pointerId,
                  row,
                  start: Number(start),
                  price: Number(marks[i].price),
                })
              }}
              onPointerMove={(e) => {
                const d = drag
                if (
                  !d ||
                  !e.currentTarget.hasPointerCapture(e.pointerId) ||
                  d.pointer !== e.pointerId
                )
                  return
                const value = priceAt(
                  chart,
                  e.clientY - pane.getBoundingClientRect().top,
                  precision
                )
                if (value === undefined) return
                const delta = Number(value) - d.start
                const rule = !delta
                  ? d.row.rule
                  : whole
                    ? shiftZone(d.row.rule, target.id, delta, precision)
                    : setPickedPrice(
                        d.row.rule,
                        target,
                        (d.price + delta).toFixed(precision)
                      )
                if (draft) moveMark(rule)
                else {
                  setDrag({
                    ...d,
                    next: delta && validRule(rule) ? rule : undefined,
                  })
                }
              }}
              onPointerUp={(e) => {
                const d = drag
                if (!d || e.pointerId !== d.pointer) return
                cancelDrag()
                if (
                  !draft &&
                  d.next &&
                  d.row.version === row.version &&
                  d.row.id === row.id &&
                  ready()
                )
                  alerts.commit?.(d.row, d.next)
              }}
              onPointerCancel={cancelDrag}
              onLostPointerCapture={cancelDrag}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  cancelDrag()
                  return
                }
                if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return
                e.preventDefault()
                if (e.repeat && !draft) return
                const delta = (e.key === "ArrowUp" ? 1 : -1) * 10 ** -precision
                adjust(
                  whole
                    ? shiftZone(row.rule, target.id, delta, precision)
                    : setPickedPrice(
                        row.rule,
                        target,
                        (Number(marks[i].price) + delta).toFixed(precision)
                      )
                )
              }}
            >
              <svg
                aria-hidden="true"
                className="size-3 fill-current"
                viewBox="0 0 12 12"
              >
                <path d="M6 0 12 6 6 12 0 6Z" />
              </svg>
            </button>
          )
        }
        return (
          <div key={key} data-alert-id={row.id}>
            {draft ? (
              <div
                style={{
                  top,
                  height: bottom === undefined ? 0 : bottom - top,
                  borderBottomWidth: zone ? 1 : 0,
                }}
                className={cn(
                  "absolute inset-x-0 border-t border-dashed bg-(--badge-info-bg)/25",
                  level
                    ? "border-(--badge-warning-fg)"
                    : "border-(--badge-info-fg)"
                )}
              />
            ) : (
              target.field !== "upper" && (
                <AlertPriceBand
                  name={row.name}
                  selected={selectedRow}
                  muted={!!selected && !selectedRow}
                  top={top}
                  bottom={bottom}
                  onFocus={() => selectMark(row, target.id)}
                  remove={
                    alerts.remove && !drag
                      ? {
                          label: t("delete"),
                          run: () => alerts.remove?.(row),
                        }
                      : undefined
                  }
                  edit={
                    editable && alerts.edit && marks[i] === actions
                      ? {
                          label: t("edit") + " " + row.name,
                          run: () => alerts.edit?.(row),
                        }
                      : undefined
                  }
                />
              )
            )}
            {(draft || editable) && handle(false)}
            {(draft || editable) && zone && handle(true)}
            {(draft || selectedRow) &&
              axis &&
              createPortal(
                <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
                  <span
                    style={{ top: y }}
                    className={cn(
                      "absolute left-0 -translate-y-1/2 rounded-xs px-1 text-[10px]/[18px] whitespace-nowrap text-background",
                      level ? "bg-(--badge-warning-fg)" : "bg-(--badge-info-fg)"
                    )}
                  >
                    {marks[i].price}
                  </span>
                </div>,
                axis
              )}
          </div>
        )
      })}
      {pick && (
        <div className="pointer-events-auto absolute top-2 right-2 flex flex-wrap justify-end gap-1">
          <Button size="sm" variant="outline" onClick={alerts.cancelPick}>
            {t("cancel")} · {copy[lang][pick.field]}
          </Button>
          {preview && (
            <Button size="sm" onClick={() => alerts.change(preview)}>
              {t("applyPrice")}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
