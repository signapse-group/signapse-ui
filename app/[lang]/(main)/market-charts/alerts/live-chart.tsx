import { useEffect, useLayoutEffect, useRef, useState } from "react"
import type { Chart } from "klinecharts"
import type { AppLocale } from "@/app/lib/i18n/config"
import type { AlertRow } from "./manager/model"
import {
  type Rule,
  type PickTarget,
  setPickedPrice,
  leaves,
} from "./conditions"
import { copy } from "./conditions/copy"
import {
  AlertPriceBand,
  CrosshairAlertAction,
  priceMarks,
} from "./chart-alerts"
import { alertCopy } from "./copy"
import { Button } from "@/components/ui/button"
import { Bell, Pencil } from "lucide-react"

export interface ChartAlerts {
  lang: AppLocale
  rows: AlertRow[]
  selected: string | null
  draft?: AlertRow
  pick?: PickTarget
  create?: (price: string) => void
  focus: (row: AlertRow) => void
  edit?: (row: AlertRow) => void
  stage?: (row: AlertRow, rule: Rule) => void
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
}: {
  pane: HTMLElement
  chart: Chart
  alerts: ChartAlerts
  precision: number
  ready: () => boolean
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

  const [cursor, setCursor] = useState<number>()
  const [positions, setPositions] = useState<number[]>([])
  const rows = draft ? [draft] : alerts.rows
  const marks = rows.flatMap((row) =>
    priceMarks(row.rule).map((mark) => ({ ...mark, row }))
  )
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
      setCursor(undefined)
    }
    function down(e: PointerEvent) {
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
      if (press?.id === e.pointerId && latest.current.alerts.pick)
        open(e.clientY - pane.getBoundingClientRect().top)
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
    function crosshair(value: unknown) {
      const data = value as { paneId?: string; y?: number } | undefined
      setCursor(
        latest.current.ready() && data?.paneId === paneId ? data.y : undefined
      )
    }
    function leave() {
      clear()
      setCursor(undefined)
    }
    chart.subscribeAction("onCrosshairChange", crosshair)
    pane.addEventListener("pointerdown", down)
    pane.addEventListener("pointermove", move)
    pane.addEventListener("pointerup", up)
    pane.addEventListener("pointercancel", clear)
    pane.addEventListener("pointerleave", leave)
    pane.addEventListener("contextmenu", menu)
    return () => {
      clear()
      chart.unsubscribeAction("onCrosshairChange", crosshair)
      pane.removeEventListener("pointerdown", down)
      pane.removeEventListener("pointermove", move)
      pane.removeEventListener("pointerup", up)
      pane.removeEventListener("pointercancel", clear)
      pane.removeEventListener("pointerleave", leave)
      pane.removeEventListener("contextmenu", menu)
    }
  }, [chart, pane, precision])
  const [drag, setDrag] = useState<null | {
    rule: Rule
    start: number
    target: PickTarget
    zone: boolean
  }>(null)
  const t = alertCopy(lang)
  const price =
    cursor === undefined ? undefined : priceAt(chart, cursor, precision)
  return (
    <div
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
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
        const staged =
          !draft &&
          selected === row.id &&
          row.status !== "expired" &&
          !!alerts.stage
        if (!draft && !staged)
          return target.field === "upper" ? null : (
            <AlertPriceBand
              key={key}
              name={row.name}
              selected={selected === row.id}
              muted={!!selected && selected !== row.id}
              top={top}
              bottom={bottom}
              onFocus={() => alerts.focus(row)}
            />
          )
        function handle(whole: boolean) {
          function adjust(rule: Rule) {
            if (staged) alerts.stage?.(row, rule)
            else moveMark(rule)
          }
          return (
            <button
              type="button"
              aria-label={whole ? row.name : copy[lang][target.field]}
              className="pointer-events-auto absolute max-w-[30%] -translate-y-1/2 cursor-ns-resize touch-none truncate rounded border bg-card px-2 py-1 text-xs focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-9"
              style={{
                top: whole ? (y + positions[pair]) / 2 : y,
                ...(whole
                  ? { left: 4, maxWidth: "32%" }
                  : { right: target.field === "lower" ? "34%" : "1%" }),
              }}
              onPointerDown={(e) => {
                const start = priceAt(
                  chart,
                  e.clientY - pane.getBoundingClientRect().top,
                  precision
                )
                if (start === undefined) return
                e.currentTarget.setPointerCapture(e.pointerId)
                setDrag({
                  rule: row.rule,
                  start: Number(start),
                  target,
                  zone: whole,
                })
              }}
              onPointerMove={(e) => {
                const d = drag
                if (!d || !e.currentTarget.hasPointerCapture(e.pointerId))
                  return
                const value = priceAt(
                  chart,
                  e.clientY - pane.getBoundingClientRect().top,
                  precision
                )
                if (value !== undefined)
                  adjust(
                    d.zone
                      ? shiftZone(
                          d.rule,
                          d.target.id,
                          Number(value) - d.start,
                          precision
                        )
                      : setPickedPrice(d.rule, d.target, value)
                  )
              }}
              onLostPointerCapture={() => {
                setDrag(null)
              }}
              onKeyDown={(e) => {
                if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return
                e.preventDefault()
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
              {whole ? row.name : marks[i].price}
            </button>
          )
        }
        return (
          <div key={key}>
            <div
              style={{
                top,
                height: bottom === undefined ? 0 : bottom - top,
                borderBottomWidth: zone ? 1 : 0,
              }}
              className="absolute inset-x-0 border-t border-dashed border-(--badge-info-fg) bg-(--badge-info-bg)/25"
            />
            {handle(false)}
            {zone && handle(true)}
            {staged && target.field !== "upper" && (
              <div
                style={{ top, left: zone ? "34%" : "1%" }}
                className="pointer-events-auto absolute flex max-w-[57%] -translate-y-1/2 items-center gap-1"
              >
                {!zone && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="min-w-0"
                    aria-pressed
                    onClick={() => alerts.focus(row)}
                  >
                    <Bell />
                    <span className="truncate">{row.name}</span>
                  </Button>
                )}
                <Button
                  size="icon-sm"
                  variant="outline"
                  aria-label={t("edit") + " " + row.name}
                  onClick={() => alerts.edit?.(row)}
                >
                  <Pencil />
                </Button>
              </div>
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
      {!draft && alerts.create && price && (
        <div
          className="pointer-events-auto absolute right-0 -translate-y-1/2"
          style={{ top: "clamp(14px, " + cursor + "px, 100% - 14px)" }}
        >
          <CrosshairAlertAction
            lang={lang}
            price={price}
            onCreate={alerts.create}
          />
        </div>
      )}
    </div>
  )
}
