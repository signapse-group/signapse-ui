"use client"
import { useCallback, useEffect, useRef, useState } from "react"
import { Star, Copy, Pencil, Trash2, Save, RefreshCw, Plus } from "lucide-react"
import { toast } from "sonner"

import type {
  Mutation,
  Preset,
  PresetSet,
  PresetError,
  PresetResult,
} from "@/app/lib/market-charts/indicator-presets"
import type { IndicatorConfig } from "./market-chart-indicators"
import { useLocalization } from "@/app/lib/i18n/provider"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

async function send(owner: number, mutation?: Mutation): Promise<PresetResult> {
  try {
    const { indicatorPresets } =
      await import("@/app/api/market-charts/indicator-presets")
    return await indicatorPresets(owner, mutation)
  } catch {
    return { error: "failure" }
  }
}

export function useIndicatorPresets(
  owner: number | undefined,
  initialize: (items: IndicatorConfig[]) => void
) {
  const [set, setCollection] = useState<PresetSet | null>(null)
  const [error, setError] = useState<PresetError | null>(null)
  const [pending, setPending] = useState(false)
  const generation = useRef<symbol | null>(null)
  const initialized = useRef(false)
  const init = useRef(initialize)
  useEffect(() => {
    init.current = initialize
  }, [initialize])
  const refresh = useCallback(async () => {
    if (!owner) return
    const token = Symbol()
    generation.current = token
    const response = await send(owner)
    if (token !== generation.current) return
    setPending(false)
    if ("error" in response) {
      setError(response.error)
      return
    }
    setError(null)
    setCollection(response.data)
    if (!initialized.current) {
      initialized.current = true
      const preset = response.data.presets.find(
        (p) => p.id === response.data.defaultPresetId
      )
      if (preset) init.current(preset.config.indicators)
    }
  }, [owner])
  useEffect(() => {
    // Skip the discarded mount in Strict Mode before dispatching a server action.
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) void refresh()
    })
    return () => {
      cancelled = true
      generation.current = null
    }
  }, [refresh])
  async function mutate(input: Mutation, replay = false) {
    if (!owner || pending) return "failure" as const
    const token = Symbol()
    generation.current = token
    setPending(true)
    const result = await send(owner, input)
    if (token !== generation.current) return "failure" as const
    if ("error" in result) {
      if (
        ["missing", "conflict", "failure", "requestConflict"].includes(
          result.error
        )
      )
        await refresh()
      else setPending(false)
      return result.error
    }
    if (replay) {
      await refresh()
      return null
    }
    setCollection(result.data)
    setError(null)
    setPending(false)
    return null
  }
  return {
    set,
    error,
    pending,
    refresh: () => {
      setPending(true)
      return refresh()
    },
    mutate,
  }
}
export type PresetController = ReturnType<typeof useIndicatorPresets>
type Draft = {
  action: "create" | "rename" | "duplicate" | "update" | "delete"
  source?: Preset
}
export function PresetPanel({
  controller,
  items,
  apply,
}: {
  controller: PresetController
  items: IndicatorConfig[]
  apply: (value: IndicatorConfig[]) => void
}) {
  const t = useLocalization().dictionary.marketCharts.presets
  const { set, error, pending, refresh, mutate } = controller
  const [draft, setDraft] = useState<Draft | null>(null)
  const [name, setName] = useState("")
  const [issue, setIssue] = useState<PresetError | null>(null)
  const [retry, setRetry] = useState<Mutation | null>(null)
  const lock = useRef(false)
  const list = set?.presets ?? []
  const full = list.length >= 20
  const named =
    draft && ["create", "rename", "duplicate"].includes(draft.action)
  const limit =
    draft && (draft.action === "create" || draft.action === "duplicate") && full
  const invalidSize =
    (draft?.action === "create" || draft?.action === "update") &&
    items.length > 30
  function start(action: Draft["action"], source?: Preset) {
    setName(action === "rename" ? (source?.name ?? "") : "")
    setIssue(null)
    setRetry(null)
    setDraft({ action, source })
  }
  async function save(input: Mutation) {
    if (lock.current) return
    lock.current = true
    try {
      const problem = await mutate(input, input === retry)
      setIssue(problem)
      setRetry(problem === "failure" ? input : null)
      if (!problem) {
        setDraft(null)
        toast.success(t.saved)
      }
    } finally {
      lock.current = false
    }
  }
  function submit() {
    if (!draft || !set || pending) return
    if (retry) {
      void save(retry)
      return
    }
    const { action, source } = draft
    const meta = {
      expectedRevision: set.revision,
      requestId: crypto.randomUUID(),
    }
    const config = { schemaVersion: 1 as const, indicators: items }
    const trimmed = name.trim()
    if (
      named &&
      list.some(
        (p) =>
          p.name.toLowerCase() === trimmed.toLowerCase() &&
          !(action === "rename" && p.id === source?.id)
      )
    ) {
      setIssue("duplicate")
      return
    }
    if (action === "create" || action === "duplicate")
      void save({
        ...meta,
        op: "create",
        name: trimmed,
        config: source?.config ?? config,
      })
    else if (source) {
      const presetId = source.id
      if (action === "rename")
        void save({ ...meta, op: action, presetId, name: trimmed })
      else if (action === "update")
        void save({ ...meta, op: action, presetId, config })
      else void save({ ...meta, op: "delete", presetId })
    }
  }
  const problem = error ?? issue
  const sourceGone =
    draft?.source &&
    draft.action !== "duplicate" &&
    !list.some((p) => p.id === draft.source?.id)
  return (
    <div className="space-y-3 px-1 pb-2">
      {problem && (
        <p role="alert" className="text-sm text-destructive">
          {t.errors[problem]}
        </p>
      )}
      {error && (
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => void refresh()}
        >
          {t.retry}
        </Button>
      )}
      {!set && !error && <p role="status">{t.loading}</p>}
      {draft ? (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <p className="font-medium wrap-anywhere">
            {t[draft.action]} {draft.source?.name}
          </p>
          {named && (
            <label className="grid gap-1">
              {t.name}
              <Input
                required
                maxLength={80}
                value={name}
                disabled={pending}
                onChange={(e) => {
                  setName(e.target.value)
                  setRetry(null)
                  setIssue(null)
                }}
              />
            </label>
          )}
          {draft.action === "delete" && <p>{t.deleteNote}</p>}
          {draft.action === "update" && <p>{t.updateNote}</p>}
          {(invalidSize || limit) && <p role="alert">{t.errors.limit}</p>}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => {
                setDraft(null)
                setIssue(null)
                setRetry(null)
              }}
            >
              {t.cancel}
            </Button>
            <Button
              type="submit"
              variant={draft.action === "delete" ? "destructive" : "default"}
              disabled={
                pending ||
                !!error ||
                !!limit ||
                !!invalidSize ||
                !!sourceGone ||
                !!(named && !name.trim())
              }
            >
              {retry
                ? t.retry
                : draft.action === "delete"
                  ? t.delete
                  : t.confirm}
            </Button>
          </div>
        </form>
      ) : (
        set && (
          <>
            <div className="flex items-center justify-between gap-2">
              <Button
                size="sm"
                disabled={pending || full || items.length > 30 || !!error}
                onClick={() => start("create")}
              >
                <Plus />
                {t.create}
              </Button>
              <span className="ml-auto text-xs text-muted-foreground">
                {list.length}/20
              </span>
              <Button
                size="icon-sm"
                variant="ghost"
                disabled={pending}
                aria-label={t.refresh}
                onClick={() => {
                  setIssue(null)
                  void refresh()
                }}
              >
                <RefreshCw />
              </Button>
            </div>
            {(full || items.length > 30) && (
              <p className="text-sm text-muted-foreground">{t.errors.limit}</p>
            )}
            {!list.length && (
              <p className="py-5 text-center text-muted-foreground">
                {t.empty}
              </p>
            )}
            {list.map((p) => {
              const selected = p.id === set.defaultPresetId
              return (
                <div key={p.id} className="space-y-2 border-t pt-3">
                  <div className="flex items-center gap-2">
                    <strong className="min-w-0 flex-1 wrap-anywhere">
                      {p.name}
                    </strong>
                    {selected && (
                      <span className="text-xs text-muted-foreground">
                        {t.default}
                      </span>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={pending}
                      onClick={() => apply(p.config.indicators)}
                    >
                      {t.apply}
                    </Button>
                  </div>
                  <p className="text-xs wrap-anywhere text-muted-foreground">
                    {p.config.indicators
                      .map(
                        (i) =>
                          i.name +
                          (i.calcParams.length
                            ? " (" + i.calcParams.join(", ") + ")"
                            : "") +
                          (i.visible ? "" : " · " + t.hidden)
                      )
                      .join(" · ") || t.none}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      disabled={pending || !!error}
                      aria-pressed={selected}
                      aria-label={(selected ? t.unset : t.set) + " " + p.name}
                      title={selected ? t.unset : t.set}
                      onClick={() =>
                        void save({
                          op: "default",
                          presetId: selected ? null : p.id,
                          requestId: crypto.randomUUID(),
                          expectedRevision: set.revision,
                        })
                      }
                    >
                      <Star fill={selected ? "currentColor" : "none"} />
                    </Button>
                    {(
                      [
                        ["rename", Pencil],
                        ["duplicate", Copy],
                        ["delete", Trash2],
                      ] as const
                    ).map(([action, Icon]) => (
                      <Button
                        key={action}
                        variant="ghost"
                        size="icon-sm"
                        title={t[action]}
                        aria-label={t[action] + " " + p.name}
                        disabled={
                          pending || !!error || (action === "duplicate" && full)
                        }
                        onClick={() => start(action, p)}
                      >
                        <Icon />
                      </Button>
                    ))}
                    <Button
                      className="ml-auto"
                      size="sm"
                      variant="ghost"
                      disabled={pending || !!error || items.length > 30}
                      onClick={() => start("update", p)}
                    >
                      <Save />
                      {t.update}
                    </Button>
                  </div>
                </div>
              )
            })}
          </>
        )
      )}
    </div>
  )
}
