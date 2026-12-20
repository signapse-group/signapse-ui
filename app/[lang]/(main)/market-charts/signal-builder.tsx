"use client"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useLocalization } from "@/app/lib/i18n/provider"
import type { Scope } from "@/app/lib/watch-alerts"
import type { SignalSnapshot } from "@/app/lib/signal-engine/v2"
import {
  notice,
  reads,
  writes,
  goal,
  type Center,
  type Settings,
  type Revision,
  type Draft,
  type Candidates,
  type Result,
} from "@/app/lib/signal-engine/builder"

export function SignalBuilder({
  scope,
  target,
  form,
}: {
  scope: Scope
  target: SignalSnapshot["target"]
  form: SignalSnapshot["monitorForm"]
}) {
  const { dictionary, locale, formatDateTime } = useLocalization()
  const t = dictionary.marketCharts.signalBuilder
  const [center, setCenter] = useState<Center>()
  const [revisions, setRevisions] = useState<Revision[]>([])
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [set, setSet] = useState<Candidates>()
  const [current, select] = useState<Draft>()
  const [name, setName] = useState("")
  const [parent, setParent] = useState("")
  const [kind, setKind] = useState("STRATEGY")
  const [intent, setIntent] = useState("MONITOR")
  const [skills, setSkills] = useState<string[]>([])
  const [min, setMin] = useState("0.2")
  const [max, setMax] = useState("0.5")
  const [message, status] = useState("")
  const [busy, lock] = useState(false)
  const [preview, show] = useState<Result>()
  const [ask, accept] = useState(false)
  function initial(): Settings {
    return {
      strategy: "",
      drawing: "",
      drawingVersion: 0,
      setRevision: 0,
      mode: "PINNED",
      buffer: "0.30",
      tolerance: "0.25",
      deadline: new Date(Date.now() + 86400000).toISOString(),
      cycles: 1,
      margin: 10,
      cooldownSeconds: 900,
      destination: null,
      language: locale === "vi" ? "vi" : "en",
      sharedOptIn: false,
    }
  }
  const [data, change] = useState(initial)
  const method = revisions.find((r) => r.id === data.strategy)
  const update = (patch: Partial<Settings>) => {
    change({ ...data, ...patch })
    show(undefined)
    status("")
  }
  async function request(action: string, body?: object) {
    const url = "/api/signal-engine/v2/builder/" + action
    const response = await fetch(
      body
        ? url
        : url +
            "?workspaceId=" +
            scope.workspaceId +
            "&assetId=" +
            scope.assetId,
      body
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...scope, ...body }),
          }
        : { cache: "no-store" }
    )
    if (!response.ok)
      throw new Error(response.status === 409 ? t.conflict : t.error)
    return response.json() as Promise<unknown>
  }
  async function run(fn: () => Promise<void>) {
    lock(true)
    status("")
    try {
      await fn()
    } catch (error) {
      show(undefined)
      status(
        error instanceof Error && error.message === t.conflict
          ? t.conflict
          : t.error
      )
    } finally {
      lock(false)
    }
  }
  async function load() {
    const [r, d, c, info] = await Promise.all(
      ["revisions", "drafts", "candidates", "center"].map((a) => request(a))
    )
    setCenter(reads.center.parse(info))
    setRevisions(reads.revisions.parse(r))
    const fresh = reads.drafts.parse(d)
    setDrafts(fresh)
    if (current && clean) {
      const latest = fresh.find((row) => row.id === current.id)
      if (latest && latest.version === current.version && !latest.task)
        select(latest)
    }
    setSet(reads.candidates.parse(c))
    show(undefined)
  }
  function adjust(id: string, change: string, direction?: string) {
    return run(async () =>
      setCenter(
        reads.center.parse(
          await request("subscriptions", {
            scope: id,
            change,
            direction,
            until:
              change === "CONTINUOUS"
                ? new Date(Date.now() + 14400000).toISOString()
                : undefined,
          })
        )
      )
    )
  }
  function open(d?: Draft) {
    select(d)
    change(d?.data ?? initial())
    show(undefined)
    accept(false)
  }
  async function save() {
    const saved = writes.drafts[1].parse(
      await request("drafts", {
        id: current?.id ?? crypto.randomUUID(),
        baseVersion: current?.version ?? 0,
        source: ask ? "ASK" : "FORM",
        data,
      })
    )
    open(saved)
    await load()
  }
  async function execute(confirm: boolean) {
    if (!current) return
    const result = writes.preview[1].parse(
      await request(confirm ? "apply" : "preview", {
        id: current.id,
        version: current.version,
        confirmed: confirm,
        requestId: crypto.randomUUID(),
      })
    )
    if (confirm) {
      open()
      await load()
      status(t.created)
    } else show(result)
  }
  const clean = current && JSON.stringify(current.data) === JSON.stringify(data)
  const options = revisions.filter((r) => r.revoked == null)
  const format = (r: Revision) =>
    r.definition.name +
    " · " +
    r.definition.goal +
    " v" +
    r.revision +
    " · " +
    r.id.slice(-6)
  return (
    <details className="min-w-0 rounded-lg border p-3 text-sm">
      <summary className="cursor-pointer font-medium">{t.title}</summary>
      <fieldset
        disabled={busy}
        className="mt-3 grid w-full min-w-0 grid-cols-1 gap-3 wrap-anywhere [&_button]:h-auto [&_button]:py-2 [&_button]:whitespace-normal [&_select]:w-full [&_select]:min-w-0 [&_select]:rounded-md [&_select]:border [&_select]:bg-background [&_select]:p-2 [&>*]:min-w-0"
      >
        <Button type="button" variant="outline" onClick={() => run(load)}>
          {t.reload}
        </Button>
        {center?.analysts.map((a) => (
          <section
            key={a.scope}
            className="grid grid-cols-1 gap-2 rounded-md border p-3"
          >
            <strong>
              {a.primary ? "★ " : ""}
              {a.strategy
                ? revisions.find((r) => r.id === a.strategy)?.definition.name
                : t.shared}{" "}
              · {a.scope.slice(-6)}
            </strong>
            <p>
              {a.gate} · {a.reviews}/{a.task ? 8 : 12} · 24h
            </p>
            {a.summary && <p className="break-words">{a.summary}</p>}
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                aria-pressed={a.primary}
                onClick={() => adjust(a.scope, "PRIMARY")}
              >
                {t.primary}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => adjust(a.scope, a.pinned ? "UNPIN" : "PIN")}
              >
                {a.pinned ? t.unpin : t.pin}
              </Button>
            </div>
            <label>
              {t.filter}
              <select
                value={a.direction}
                onChange={(e) => adjust(a.scope, "FILTER", e.target.value)}
              >
                <option>ALL</option>
                <option>BUY</option>
                <option>SELL</option>
              </select>
            </label>
            {!a.task && (
              <>
                {a.continuousUntil && (
                  <time>
                    {formatDateTime(a.continuousUntil, {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </time>
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    adjust(a.scope, a.continuousUntil ? "STOP" : "CONTINUOUS")
                  }
                >
                  {a.continuousUntil ? t.stop : t.continuous}
                </Button>
              </>
            )}
          </section>
        ))}
        {center?.tasks.map((row) => (
          <details key={row.task}>
            <summary>
              {t.history} · {row.task.slice(-6)} · {row.cycle}/{row.limit} ·{" "}
              {row.reason}
            </summary>
            <p>
              {t.end} ·{" "}
              {formatDateTime(row.deadline, {
                dateStyle: "short",
                timeStyle: "short",
              })}
            </p>
            {row.history.map((event, i) => (
              <p key={i}>
                {event.cycle} ·{" "}
                {formatDateTime(event.at, {
                  dateStyle: "short",
                  timeStyle: "short",
                })}{" "}
                · {event.event} {event.result} {event.delivery}
              </p>
            ))}
          </details>
        ))}
        {set && (
          <>
            <details>
              <summary>{t.publish}</summary>
              <div className="grid grid-cols-1 gap-2 py-2">
                <label>
                  {t.name}
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                <select
                  aria-label={t.title}
                  value={kind}
                  onChange={(e) => {
                    setKind(e.target.value)
                    setParent("")
                  }}
                >
                  <option>STRATEGY</option>
                  <option>SKILL</option>
                </select>
                <select
                  aria-label={t.select}
                  value={intent}
                  onChange={(e) => {
                    setIntent(e.target.value)
                    setSkills([])
                  }}
                >
                  {goal.options.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
                <label>
                  {t.parent}
                  <select
                    value={parent}
                    onChange={(e) => setParent(e.target.value)}
                  >
                    <option value="">{t.newMethod}</option>
                    {options
                      .filter((r) => r.definition.kind === kind)
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          {format(r)}
                        </option>
                      ))}
                  </select>
                </label>
                {intent !== "NOTIFY" && (
                  <div className="flex gap-2">
                    <label>
                      Min ATR
                      <Input
                        value={min}
                        onChange={(e) => setMin(e.target.value)}
                      />
                    </label>
                    <label>
                      Max ATR
                      <Input
                        value={max}
                        onChange={(e) => setMax(e.target.value)}
                      />
                    </label>
                  </div>
                )}
                {kind === "STRATEGY" &&
                  options
                    .filter(
                      (r) =>
                        r.definition.kind === "SKILL" &&
                        r.definition.goal === intent
                    )
                    .map((r) => (
                      <label key={r.id}>
                        <input
                          type="checkbox"
                          checked={skills.includes(r.id)}
                          onChange={(e) =>
                            setSkills(
                              e.target.checked
                                ? [...skills, r.id]
                                : skills.filter((x) => x !== r.id)
                            )
                          }
                        />{" "}
                        {format(r)}
                      </label>
                    ))}
                <Button
                  type="button"
                  disabled={!name.trim()}
                  onClick={() =>
                    run(async () => {
                      const r = writes.revisions[1].parse(
                        await request("revisions", {
                          requestId: crypto.randomUUID(),
                          parent: parent || null,
                          definition: {
                            kind,
                            name,
                            goal: intent,
                            minimum: Number(min),
                            maximum: Number(max),
                            skills: kind === "SKILL" ? [] : skills,
                            required: ["LAST"],
                          },
                        })
                      )
                      await load()
                      setParent(r.id)
                      if (kind === "STRATEGY")
                        update({
                          strategy: r.id,
                          notices: null,
                          reentries: null,
                        })
                    })
                  }
                >
                  {t.publish}
                </Button>
              </div>
            </details>
            <select
              aria-label={t.draft}
              value={current?.id ?? ""}
              onChange={(e) =>
                open(drafts.find((d) => d.id === e.target.value))
              }
            >
              <option value="">{t.draft}</option>
              {drafts
                .filter((d) => !d.task)
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.id.slice(-8)} v{d.version}
                    {d.proposal ? " · Ask" : ""}
                  </option>
                ))}
            </select>
            {current?.proposal && (
              <div className="break-words">
                {Object.entries(current.proposal)
                  .filter(([k, v]) => current.data[k as keyof Settings] !== v)
                  .map(([k, v]) => (
                    <p key={k}>
                      {k} · {String(current.data[k as keyof Settings])} →{" "}
                      {String(v)}
                    </p>
                  ))}
                <Button
                  type="button"
                  onClick={() => {
                    accept(true)
                    update(current.proposal!)
                  }}
                >
                  {t.review}
                </Button>
              </div>
            )}
            <label>
              {t.select}
              <select
                value={data.strategy}
                onChange={(e) =>
                  update({
                    strategy: e.target.value,
                    notices: null,
                    reentries: null,
                  })
                }
              >
                <option value="">—</option>
                {options
                  .filter((r) => r.definition.kind === "STRATEGY")
                  .map((r) => (
                    <option value={r.id} key={r.id}>
                      {format(r)}
                    </option>
                  ))}
              </select>
            </label>
            {method && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  if (window.confirm(t.revoke))
                    void run(async () => {
                      await request("retire", {
                        revision: method.id,
                        revoke: true,
                      })
                      await load()
                      open()
                    })
                }}
              >
                {t.disable}
              </Button>
            )}
            <label>
              {t.drawing}
              <select
                value={data.drawing}
                onChange={(e) => {
                  const d = set.drawings.find((x) => x.id === e.target.value)
                  update({
                    drawing: d?.id ?? "",
                    drawingVersion: d?.version ?? 0,
                    setRevision: set.revision,
                  })
                }}
              >
                <option value="">—</option>
                {set.drawings
                  .filter((d) => d.data.tool === "rectangle")
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.data.points.map((p) => p.price).join(" – ")} ·{" "}
                      {d.id.slice(-6)} v{d.version}
                    </option>
                  ))}
              </select>
            </label>
            <select
              aria-label="H1"
              value={data.mode}
              onChange={(e) =>
                update({
                  mode: e.target.value === "FOLLOW" ? "FOLLOW" : "PINNED",
                })
              }
            >
              <option>PINNED</option>
              <option>FOLLOW</option>
            </select>
            {method?.definition.goal === "MONITOR" && (
              <label>
                {t.reentries}
                <Input
                  type="number"
                  min={0}
                  max={2}
                  value={data.reentries ?? 2}
                  onChange={(event) =>
                    update({ reentries: Number(event.target.value) })
                  }
                />
              </label>
            )}
            {method &&
              method.definition.goal !== "NOTIFY" &&
              form?.fields.map((f) => (
                <label key={f.name}>
                  {f.name} · {f.unit}
                  <Input
                    disabled={f.fixed != null}
                    type="number"
                    min={f.min}
                    max={f.max}
                    step={f.step}
                    value={
                      f.fixed ??
                      (f.name === "buffer" ? data.buffer : data.tolerance) ??
                      ""
                    }
                    onChange={(e) => update({ [f.name]: e.target.value })}
                  />
                </label>
              ))}
            <label>
              {t.end}
              <Input
                type="datetime-local"
                value={new Date(
                  Date.parse(data.deadline) -
                    new Date(data.deadline).getTimezoneOffset() * 60000
                )
                  .toISOString()
                  .slice(0, 16)}
                onChange={(e) => {
                  if (e.target.value)
                    update({ deadline: new Date(e.target.value).toISOString() })
                }}
              />
            </label>
            <label>
              {t.cycles}
              <Input
                type="number"
                min={1}
                max={5}
                value={data.cycles}
                onChange={(e) => update({ cycles: Number(e.target.value) })}
              />
            </label>
            {data.cycles > 1 && (
              <>
                <label>
                  {t.cooldown}
                  <Input
                    type="number"
                    min={1}
                    value={data.cooldownSeconds}
                    onChange={(e) =>
                      update({ cooldownSeconds: Number(e.target.value) })
                    }
                  />
                </label>
                <label>
                  {t.margin}
                  <Input
                    type="number"
                    min={0}
                    value={data.margin}
                    onChange={(e) => update({ margin: Number(e.target.value) })}
                  />
                </label>
              </>
            )}
            {target && (
              <label>
                <input
                  type="checkbox"
                  checked={data.destination === target.destination}
                  onChange={(e) =>
                    update({
                      destination: e.target.checked ? target.destination : null,
                      notices: null,
                      sharedOptIn:
                        e.target.checked &&
                        target.type !== "PRIVATE" &&
                        window.confirm(t.confirmGroup),
                    })
                  }
                />{" "}
                {t.send} {target.type} · {target.label}
              </label>
            )}
            {data.destination && method?.definition.goal === "MONITOR" && (
              <fieldset className="grid grid-cols-1 gap-2">
                <legend>{t.notice}</legend>
                {notice.options.map((event) => {
                  const selected: NonNullable<Settings["notices"]> =
                    data.notices ?? ["CONFIRM"]
                  return (
                    <label key={event}>
                      <input
                        type="checkbox"
                        checked={selected.includes(event)}
                        onChange={(e) =>
                          update({
                            notices: e.target.checked
                              ? [...selected, event]
                              : selected.filter((n) => n !== event),
                          })
                        }
                      />{" "}
                      {t[event]}
                    </label>
                  )
                })}
              </fieldset>
            )}
            <Button
              type="button"
              disabled={
                !method ||
                !data.drawing ||
                !!clean ||
                data.notices?.length === 0
              }
              onClick={() => run(save)}
            >
              {t.save}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!clean}
              onClick={() => run(() => execute(false))}
            >
              {t.preview}
            </Button>
            {preview && (
              <div className="grid grid-cols-1 gap-2 rounded-md border p-3">
                <p>
                  BTC/USDT · LAST · M15 / H1 · {data.mode} v
                  {data.drawingVersion}
                </p>
                <p>
                  {preview.lower} – {preview.upper} ·{" "}
                  {preview.priceHistory?.last}{" "}
                  {preview.analysis?.history?.outcome} {preview.gap}{" "}
                  {preview.analysis?.gate}
                </p>
                <p>
                  {data.destination ? target?.label : t.none} · {data.language}
                </p>
                {method?.definition.goal !== "NOTIFY" && <p>{t.risk}</p>}
                <Button
                  type="button"
                  disabled={
                    !clean ||
                    !!preview.gap ||
                    (!!data.destination &&
                      target?.destination !== data.destination)
                  }
                  onClick={() => run(() => execute(true))}
                >
                  {t.apply}
                </Button>
              </div>
            )}
          </>
        )}
        {message && <p role="status">{message}</p>}
      </fieldset>
    </details>
  )
}
