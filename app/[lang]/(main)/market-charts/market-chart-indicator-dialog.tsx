"use client"

import { PresetPanel, type PresetController } from "./market-chart-presets"
import { useState, useImperativeHandle, type Ref } from "react"
import {
  ArrowUp,
  ArrowDown,
  Check,
  Copy,
  Eye,
  EyeOff,
  Plus,
  Settings2,
  Trash2,
  X,
} from "lucide-react"
import { useLocalization } from "@/app/lib/i18n/provider"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useOverlayPortalContainer } from "@/components/ui/overlay-portal-container"
import type { IndicatorEditorData } from "./market-chart-canvas"
import {
  defaults,
  groups,
  isSignapse,
  unavailable,
  validParams,
  variable,
  type IndicatorConfig,
  type IndicatorName,
} from "./market-chart-indicators"

interface Props {
  editorRef?: Ref<(id: string) => void>
  presets?: PresetController
  open: boolean
  onOpenChange: (open: boolean) => void
  finalFocus: () => HTMLElement | true
  items: IndicatorConfig[]
  volume: boolean
  onChange: (items: IndicatorConfig[]) => void
  getEditor: (id: string) => IndicatorEditorData | null
}

export function IndicatorDialog({
  open,
  editorRef,
  presets,
  onOpenChange,
  finalFocus,
  items,
  volume,
  onChange,
  getEditor,
}: Props) {
  const presetLabels = useLocalization().dictionary.marketCharts.presets
  const t = useLocalization().dictionary.marketCharts.indicators
  const portal = useOverlayPortalContainer()
  const [query, setQuery] = useState("")
  const [tab, setTab] = useState("all")
  const [editor, setEditor] = useState<{
    item: IndicatorConfig
    data: IndicatorEditorData
    mode: "edit" | "duplicate"
  } | null>(null)
  function openEditor(item: IndicatorConfig, mode: "edit" | "duplicate") {
    const data = getEditor(item.id)
    if (data) setEditor({ item, data, mode })
  }
  useImperativeHandle(editorRef, () => (id: string) => {
    const item = items.find((i) => i.id === id)
    if (item) {
      openEditor(item, "edit")
      setTab("active")
      onOpenChange(true)
    }
  })
  function move(index: number, delta: number) {
    const next = items.slice()
    const [item] = next.splice(index, 1)
    next.splice(index + delta, 0, item)
    onChange(next)
  }
  function replace(updated: IndicatorConfig) {
    onChange(items.map((item) => (item.id === updated.id ? updated : item)))
  }
  function add(name: IndicatorName) {
    if (items.some((item) => item.name === name)) return
    onChange([
      ...items,
      {
        name,
        calcParams: defaults[name],
        id: crypto.randomUUID(),
        visible: true,
      },
    ])
  }
  const sections = Object.entries(groups)
    .map(([key, list]) => ({
      title: t[key as keyof typeof groups],
      matches: list.filter(
        (name) =>
          (tab !== "signapse" || isSignapse(name)) &&
          (name + " " + t.options[name])
            .toLowerCase()
            .includes(query.trim().toLowerCase())
      ),
    }))
    .filter((section) => section.matches.length)
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setEditor(null)
          setQuery("")
          setTab("all")
        }
        onOpenChange(next)
      }}
    >
      <DialogContent
        portalContainer={portal}
        closeLabel={t.close}
        finalFocus={finalFocus}
        className="flex max-h-[88dvh] flex-col gap-3 overflow-hidden sm:max-w-lg"
      >
        <DialogHeader className="pr-8">
          <DialogTitle>
            {editor ? t[editor.mode] + " · " + editor.item.name : t.title}
          </DialogTitle>
          <DialogDescription>
            {editor?.mode === "duplicate"
              ? t.duplicateDescription
              : editor
                ? t.options[editor.item.name]
                : t.description}
          </DialogDescription>
        </DialogHeader>
        {editor ? (
          <Settings
            {...editor}
            cancel={() => setEditor(null)}
            save={(item) => {
              if (editor.mode === "duplicate") {
                onChange([...items, { ...item, id: crypto.randomUUID() }])
              } else {
                replace(item)
              }
              setEditor(null)
            }}
          />
        ) : (
          <>
            <Tabs value={tab} onValueChange={(v) => setTab(String(v))}>
              <TabsList
                className={
                  presets
                    ? "grid h-auto! w-full grid-cols-2 sm:grid-cols-4"
                    : "w-full"
                }
              >
                <TabsTrigger value="all">{t.all}</TabsTrigger>
                <TabsTrigger value="active">
                  {t.active} ({items.length})
                </TabsTrigger>
                <TabsTrigger value="signapse">{t.signapse}</TabsTrigger>
                {presets && (
                  <TabsTrigger value="presets">{presetLabels.tab}</TabsTrigger>
                )}
              </TabsList>
            </Tabs>
            {tab !== "active" && tab !== "presets" && (
              <Input
                type="search"
                placeholder={t.search}
                aria-label={t.search}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            )}
            <div
              key={tab}
              className="h-[min(55dvh,28rem)] min-h-0 overflow-y-auto overscroll-contain"
            >
              {tab === "presets" && presets ? (
                <PresetPanel
                  controller={presets}
                  items={items}
                  apply={(items) => {
                    onChange(items)
                    setTab("active")
                  }}
                />
              ) : tab === "active" ? (
                <>
                  {!items.length && (
                    <p className="py-8 text-center text-muted-foreground">
                      {t.noActive}
                    </p>
                  )}
                  {items.map((item, index) => {
                    const { id, name, visible, calcParams } = item
                    const reason = unavailable(name, volume)
                    const title =
                      name +
                      (calcParams.length
                        ? " (" + calcParams.join(", ") + ")"
                        : "")
                    return (
                      <div
                        key={id}
                        className="flex flex-wrap items-center gap-1 border-b py-2 last:border-0"
                      >
                        <div className="min-w-0 basis-full wrap-anywhere sm:flex-1">
                          <div className="font-medium tabular-nums">
                            {title}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {reason ? t[reason] : t.options[name]}
                          </p>
                        </div>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          disabled={index === 0}
                          aria-label={presetLabels.up + " " + title}
                          onClick={() => move(index, -1)}
                        >
                          <ArrowUp />
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          disabled={index === items.length - 1}
                          aria-label={presetLabels.down + " " + title}
                          onClick={() => move(index, 1)}
                        >
                          <ArrowDown />
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          disabled={!!reason}
                          aria-label={(visible ? t.hide : t.show) + " " + title}
                          onClick={() =>
                            replace({ ...item, visible: !visible })
                          }
                        >
                          {visible ? <Eye /> : <EyeOff />}
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          disabled={!!reason || !visible}
                          aria-label={t.edit + " " + title}
                          onClick={() => openEditor(item, "edit")}
                        >
                          <Settings2 />
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          disabled={!!reason || !visible}
                          aria-label={t.duplicate + " " + title}
                          onClick={() => openEditor(item, "duplicate")}
                        >
                          <Copy />
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label={t.remove + " " + title}
                          onClick={() =>
                            onChange(items.filter((i) => i.id !== id))
                          }
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    )
                  })}
                </>
              ) : (
                <>
                  {!sections.length && (
                    <p className="py-8 text-center text-muted-foreground">
                      {t.empty}
                    </p>
                  )}
                  {sections.map(({ title, matches }) => (
                    <section key={title}>
                      <h3 className="sticky top-0 z-10 bg-popover px-2 py-2 text-xs font-medium text-muted-foreground">
                        {title}
                      </h3>
                      {matches.map((name) => {
                        const reason = unavailable(name, volume)
                        const added = items.some((item) => item.name === name)
                        return (
                          <Button
                            key={name}
                            variant="ghost"
                            disabled={!!reason || added}
                            className="h-auto w-full justify-start gap-3 px-2 py-2 text-left whitespace-normal"
                            onClick={() => add(name)}
                          >
                            <span className="w-17 shrink-0 font-mono text-xs">
                              {name}
                            </span>
                            <span className="flex-1 text-sm font-normal">
                              {t.options[name]}{" "}
                              {isSignapse(name) && (
                                <span className="ml-2 text-xs text-muted-foreground">
                                  {t.signapse}
                                </span>
                              )}
                              {reason && (
                                <span className="block text-xs">
                                  {t[reason]}
                                </span>
                              )}
                            </span>
                            {added ? (
                              <>
                                <span className="sr-only">{t.added}</span>
                                <Check />
                              </>
                            ) : (
                              !reason && (
                                <>
                                  <span className="sr-only">{t.add}</span>
                                  <Plus />
                                </>
                              )
                            )}
                          </Button>
                        )
                      })}
                    </section>
                  ))}
                </>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function hex(value: string) {
  if (value.startsWith("#")) return value
  return (
    "#" +
    value
      .match(/\d+/g)
      ?.slice(0, 3)
      .map((n) => Number(n).toString(16).padStart(2, "0"))
      .join("")
  )
}

function Settings({
  item,
  data,
  cancel,
  save,
}: {
  item: IndicatorConfig
  data: IndicatorEditorData
  cancel: () => void
  save: (item: IndicatorConfig) => void
}) {
  const t = useLocalization().dictionary.marketCharts.indicators
  const { indicator, theme } = data
  const { name } = item
  const [draft, setDraft] = useState(item)
  const p = draft.calcParams
  const figures = indicator.regenerateFigures?.(p) ?? indicator.figures
  const lines = figures
    .filter((f) => f.type === "line")
    .map((f, i) => {
      const base = theme.lines[i % theme.lines.length]
      return {
        label: f.title?.replace(/:\s*$/, "") || f.key,
        ...(draft.lines?.[i] ?? { color: hex(base.color), size: base.size }),
      }
    })
  const polygon = figures.some((f) => f.type === "circle")
    ? theme.circles[0]
    : figures.some((f) => f.type === "bar")
      ? theme.bars[0]
      : null
  const labels: Partial<Record<IndicatorName, string[]>> = {
    MACD: [t.fast, t.slow, t.signal],
    DMA: [t.fast, t.slow, "AMA"],
    AO: [t.fast, t.slow],
    BOLL: [t.period, t.factor],
    SAR: [t.start, t.step, t.maximum],
    ICHIMOKU: ["Tenkan", "Kijun", "Senkou B", t.displacement],
    KDJ: [t.period, "K", "D"],
    SMA: [t.period, t.factor],
    DMI: ["DI", "ADX"],
  }
  const valid = validParams(name, p)
  const error = p.some((n) => n <= 0 || n > 1000 || !Number.isInteger(n))
    ? t.invalid
    : name === "SAR"
      ? t.sarLimit
      : name === "SMA"
        ? t.weight
        : t.order
  function updateParams(calcParams: number[], removeIndex?: number) {
    setDraft({
      ...draft,
      calcParams,
      lines: draft.lines
        ? calcParams.map((_, i) => {
            const index =
              removeIndex !== undefined && i >= removeIndex ? i + 1 : i
            const base = theme.lines[i % theme.lines.length]
            return (
              draft.lines?.[index] ?? {
                color: hex(base.color),
                size: base.size,
              }
            )
          })
        : undefined,
    })
  }
  function updateLine(index: number, patch: { color?: string; size?: number }) {
    setDraft({
      ...draft,
      lines: lines.map(({ color, size }, i) => ({
        color,
        size,
        ...(index === i ? patch : {}),
      })),
    })
  }
  return (
    <form
      className="flex min-h-0 flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) save(draft)
      }}
    >
      <div className="min-h-0 space-y-4 overflow-y-auto px-1 py-1">
        {!!p.length && (
          <fieldset className="space-y-2">
            <legend className="mb-2 font-medium">{t.parameters}</legend>
            {p.map((value, i) => (
              <div className="flex items-center gap-2" key={i}>
                <label className="flex flex-1 items-center justify-between gap-2">
                  {labels[name]?.[i] ?? t.period + " " + (i + 1)}
                  <Input
                    className="w-28 tabular-nums"
                    type="number"
                    required
                    min={name === "BOLL" && i === 1 ? 0.01 : 1}
                    max={1000}
                    step={name === "BOLL" && i === 1 ? "any" : 1}
                    value={value || ""}
                    onChange={(e) =>
                      updateParams(
                        p.map((n, j) => (i === j ? Number(e.target.value) : n))
                      )
                    }
                  />
                </label>
                {variable.has(name) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={p.length === 1}
                    aria-label={t.remove + " " + (i + 1)}
                    onClick={() =>
                      updateParams(
                        p.filter((_, j) => j !== i),
                        i
                      )
                    }
                  >
                    <X />
                  </Button>
                )}
              </div>
            ))}
            {variable.has(name) && (
              <Button
                variant="outline"
                type="button"
                size="sm"
                disabled={p.length >= 10}
                onClick={() =>
                  updateParams([...p, Math.min(1000, (p.at(-1) ?? 0) + 1)])
                }
              >
                <Plus />
                {t.addLine}
              </Button>
            )}
            {!valid && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </fieldset>
        )}
        <fieldset className="space-y-2">
          <legend className="mb-2 font-medium">{t.style}</legend>
          {lines.map(({ label, color, size }, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="flex-1 font-mono text-xs">{label}</span>
              <Input
                type="color"
                aria-label={t.color + " " + label}
                className="w-12 cursor-pointer p-1"
                value={color}
                onChange={(e) => updateLine(i, { color: e.target.value })}
              />
              <Input
                type="number"
                aria-label={t.width + " " + label}
                className="w-16"
                min={1}
                max={5}
                required
                value={size || ""}
                onChange={(e) =>
                  updateLine(i, { size: Number(e.target.value) })
                }
              />
              px
            </div>
          ))}
          {polygon &&
            (["upColor", "downColor"] as const).map((key) => (
              <label key={key} className="flex items-center justify-between">
                {key === "upColor" ? t.up : t.down}
                <Input
                  type="color"
                  className="w-12 cursor-pointer p-1"
                  value={draft.colors?.[key] ?? hex(polygon[key])}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      colors: {
                        upColor: hex(polygon.upColor),
                        downColor: hex(polygon.downColor),
                        ...draft.colors,
                        [key]: e.target.value,
                      },
                    })
                  }
                />
              </label>
            ))}
        </fieldset>
      </div>
      <div className="flex items-center gap-2 border-t pt-3">
        <Button
          size="sm"
          type="button"
          variant="ghost"
          className="mr-auto"
          onClick={() =>
            setDraft({
              id: item.id,
              name,
              visible: item.visible,
              calcParams: defaults[name],
            })
          }
        >
          {t.reset}
        </Button>
        <Button size="sm" type="button" variant="outline" onClick={cancel}>
          {t.cancel}
        </Button>
        <Button size="sm" type="submit" disabled={!valid}>
          {t.apply}
        </Button>
      </div>
    </form>
  )
}
