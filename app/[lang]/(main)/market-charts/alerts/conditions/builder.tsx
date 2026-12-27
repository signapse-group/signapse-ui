import { Check, Plus, X } from "lucide-react"
import { useId, useLayoutEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { AlertSelect } from "../alert-select"
import { copy } from "./copy"
import { ConditionFields } from "./fields"
import { BoundaryTime } from "./boundary-time"
import { signalErrors } from "./signals"
import type { ConditionProps } from "./preview"
import {
  type Rule,
  type Group,
  type Leaf,
  type PickTarget,
  type Result,
  leaf,
  isAdvanced,
  leaves,
  compact,
  updateLeaf,
  signature,
  fields,
  fieldError,
  conditionType,
} from "./model"

type Props = ConditionProps & {
  onChange: (rule: Rule) => void
  onPick?: (target: PickTarget) => void
  serverField?: string
  advancedEnabled?: boolean
}

function useConditionFocus(value: Rule) {
  const section = useRef<HTMLElement>(null)
  const focusAfterEdit = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (!focusAfterEdit.current) return
    const row = Array.from(
      section.current?.querySelectorAll<HTMLElement>("[data-condition-id]") ??
        []
    ).find((node) => node.dataset.conditionId === focusAfterEdit.current)
    row
      ?.querySelector<HTMLElement>('[role="combobox"]')
      ?.focus({ preventScroll: true })
    row?.scrollIntoView?.({ block: "center" })
    focusAfterEdit.current = null
  }, [value])
  return {
    section,
    requestFocus: (id: string | null) => {
      focusAfterEdit.current = id
    },
  }
}
export function Conditions({
  value,
  preview,
  lang,
  asset,
  onChange,
  onPick,
  serverField,
  advancedEnabled,
}: Props) {
  const t = copy[lang],
    items = leaves(value),
    advanced = isAdvanced(value)
  const full = items.length >= 5
  const issueId = useId()
  const { section, requestFocus } = useConditionFocus(value)
  const currency = asset.split("/")[1] || "USD"
  const blocked =
    preview?.issue === "contradictory" ||
    (preview?.issue === "always" && !value.event)
  const label = (item: Leaf) => "C" + (items.indexOf(item) + 1)
  function eventHint(event: Leaf) {
    switch (event.operator) {
      case "newEvent":
        return t.checkNews
      case "beforeRelease":
        return t.checkReminder
      case "released":
        return t.checkRelease
      default:
        return conditionType(event.operator) === "candle"
          ? t.checkClose(event.interval)
          : t.checkTick
    }
  }
  function changeGroup(group: Group | null, next: Group["children"]) {
    if (!group) return
    onChange(
      compact({
        ...value,
        children: next.length
          ? value.children.map((child) =>
              child.id === group.id ? { ...group, children: next } : child
            )
          : value.children.filter((x) => x.id !== group.id),
      })
    )
  }
  function remove(item: Leaf, group: Group | null) {
    requestFocus(
      (items[items.indexOf(item) + 1] ?? items[items.indexOf(item) - 1])?.id
    )
    if (group)
      changeGroup(
        group,
        group.children.filter((x) => x !== item)
      )
    else if (item === value.event)
      onChange(compact({ ...value, event: undefined }))
    else
      onChange(
        compact({
          ...value,
          children: value.children.filter((x) => x !== item),
        })
      )
  }
  function add(group: Group | null, nested = false) {
    if (full) return
    const item = leaf({ id: crypto.randomUUID() })
    requestFocus(item.id)
    if (group) changeGroup(group, [...group.children, item])
    else
      onChange({
        ...value,
        children: [
          ...value.children,
          nested
            ? {
                logic: "OR",
                not: false,
                id: crypto.randomUUID(),
                children: [item],
              }
            : item,
        ],
      })
  }
  function negate(pressed: boolean, name: string, toggle: () => void) {
    return (
      <Button
        type="button"
        size="sm"
        variant={pressed ? "outline" : "ghost"}
        className="gap-1 px-1.5 text-[11px]"
        aria-label={t.negate + " " + name}
        aria-pressed={pressed}
        onClick={toggle}
      >
        {pressed && <Check className="size-3" />}NOT
      </Button>
    )
  }
  function removeButton(name: string, onClick: () => void) {
    return (
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        aria-label={t.remove + " " + name}
        onClick={onClick}
      >
        <X />
      </Button>
    )
  }
  function row(item: Leaf, group: Group | null, path: string) {
    const index = items.indexOf(item)
    const event = item === value.event
    const result = preview?.rows[item.id]
    const skipped = preview?.status === "skipped" && result?.skippedDetail
    const detail = skipped || result?.detail
    const status = skipped
      ? t.unavailable
      : result?.result === null
        ? t.waiting
        : result?.result
          ? t.yes
          : event
            ? advanced
              ? t.event
              : t.waitingEvent
            : t.no
    const field = serverField?.startsWith(path + ".")
      ? "condition" + serverField.slice(path.length)
      : undefined
    const invalid =
      serverField === path ||
      !!field ||
      (blocked &&
        (preview?.invalidIds?.length
          ? preview.invalidIds.includes(item.id)
          : !event))
    const duplicate =
      (preview?.duplicateIds?.includes(item.id) &&
        !preview.duplicateIds.includes(group?.id ?? "root")) ||
      (signalErrors(item).size === 0 &&
        fields(item.operator).every((f) => !fieldError(item, f)) &&
        (group ?? value).children.some(
          (other) =>
            !("children" in other) &&
            items.indexOf(other) < index &&
            signature(other) === signature(item)
        ))
    const change = (next: Leaf) =>
      onChange(updateLeaf(advanced ? value : compact(value), next))
    return (
      <div
        key={item.id}
        data-condition-id={item.id}
        role="group"
        aria-label={label(item)}
        aria-describedby={invalid && blocked ? issueId : undefined}
        className={cn(
          "grid gap-1.5",
          advanced ? "px-2.5 py-2" : "rounded-xl border bg-muted/50 p-3",
          invalid && "bg-destructive/10",
          !invalid && duplicate && "bg-[var(--badge-warning-bg)]/50"
        )}
      >
        {advanced && (
          <div className="flex items-center gap-1 text-xs">
            <span
              className={cn(
                "mr-auto font-medium",
                [
                  "text-[var(--badge-warning-fg)]",
                  "text-[var(--badge-info-fg)]",
                  "text-chart-4",
                  "text-[var(--badge-success-fg)]",
                  "text-chart-5",
                ][index]
              )}
            >
              {label(item)}
            </span>
            {!event &&
              negate(item.not, label(item), () =>
                change({ ...item, not: !item.not })
              )}
            {items.length > 1 &&
              removeButton(label(item), () => remove(item, group))}
          </div>
        )}
        <ConditionFields
          item={item}
          lang={lang}
          currency={currency}
          simple={!advanced}
          hasEvent={!!value.event}
          allowEvent={
            event ||
            (!group &&
              !value.event &&
              !item.not &&
              !value.not &&
              (value.logic === "AND" || items.length === 1))
          }
          onChange={change}
          serverField={field}
          onPick={onPick}
        />
        {result && (
          <p className="text-xs text-muted-foreground">
            <span
              className={
                result.result === null
                  ? "text-[var(--badge-info-fg)]"
                  : result.result
                    ? "text-[var(--badge-success-fg)]"
                    : undefined
              }
            >
              {item.not && result.result !== null
                ? "NOT · " +
                  (result.result ? t.false : t.true) +
                  " → " +
                  (result.result ? t.true : t.false)
                : status}
            </span>
            {detail &&
              detail !== status &&
              !(event && detail === t.waitingEvent) &&
              " · " + detail}
            {result.boundary && !skipped && (
              <BoundaryTime lang={lang} at={result.boundary} />
            )}
          </p>
        )}
        {duplicate && (
          <p role="status" className="text-xs text-[var(--badge-warning-fg)]">
            {t.duplicate}
          </p>
        )}
      </div>
    )
  }
  function groupView(group: Group | null, path: string) {
    const current = group ?? value
    const name = group
      ? t.group + " " + group.children.map(label).join(", ")
      : t.group
    const id = group?.id ?? "root"
    const result = preview?.groups[id]
    const invalid =
      serverField === path ||
      serverField === path + ".logic" ||
      serverField === path + ".negated" ||
      serverField === path + ".children" ||
      (blocked && preview?.invalidIds?.includes(id))
    const resultText = (x: Result) =>
      x === null ? t.unknown : x ? t.true : t.false
    function change(patch: Partial<Pick<Group, "logic" | "not">>) {
      onChange(
        group
          ? {
              ...value,
              children: value.children.map((x) =>
                x === group ? { ...group, ...patch } : x
              ),
            }
          : { ...value, ...patch }
      )
    }
    return (
      <div
        role="group"
        aria-label={name}
        aria-describedby={invalid && blocked ? issueId : undefined}
        className={cn(
          "divide-y rounded-xl border bg-muted/25",
          invalid && "border-destructive",
          group && "mx-2 my-1.5"
        )}
      >
        <div className="flex flex-wrap items-center gap-1.5 bg-muted/30 px-2.5 py-1.5">
          <AlertSelect
            className="w-fit"
            label={t.logic + " " + name}
            invalid={!!invalid}
            value={current.logic}
            options={["AND", "OR"].map((value) => ({ value, label: value }))}
            onChange={(logic) => change({ logic: logic as Group["logic"] })}
          />
          {negate(current.not, name, () => change({ not: !current.not }))}
          <span
            className={cn(
              "ml-auto text-xs",
              result?.after === null
                ? "text-[var(--badge-info-fg)]"
                : result?.after
                  ? "text-[var(--badge-success-fg)]"
                  : "text-muted-foreground"
            )}
          >
            {result &&
              (current.not ? resultText(result.before) + " → " : "") +
                resultText(result.after)}
          </span>
          {group &&
            group.children.length < items.length &&
            removeButton(name, () => {
              requestFocus(
                items.find((item) => !group.children.includes(item))?.id ?? null
              )
              changeGroup(group, [])
            })}
        </div>
        {preview?.duplicateIds?.includes(id) && (
          <p
            role="status"
            className="px-2.5 py-1 text-xs text-[var(--badge-warning-fg)]"
          >
            {t.duplicate}
          </p>
        )}
        {current.children.map((x, i) => {
          const child = path + ".children[" + i + "]"
          return "children" in x ? (
            <div key={x.id}>{groupView(x, child)}</div>
          ) : (
            row(x, group, child + ".condition")
          )
        })}
        {advancedEnabled && (
          <div className="flex flex-wrap items-center gap-1 px-2 py-1">
            <Button
              type="button"
              size="xs"
              variant="ghost"
              className="text-(color:--badge-info-fg) hover:text-(color:--badge-info-fg)"
              aria-label={t.add + (group ? " · " + name : "")}
              disabled={full}
              onClick={() => add(group)}
            >
              <Plus />
              {t.condition}
            </Button>
            {!group && (
              <Button
                type="button"
                size="xs"
                variant="ghost"
                className="text-(color:--badge-info-fg) hover:text-(color:--badge-info-fg)"
                disabled={full}
                onClick={() => add(null, true)}
              >
                <Plus />
                {t.group}
              </Button>
            )}
          </div>
        )}
      </div>
    )
  }
  return (
    <section
      ref={section}
      aria-label={t.conditions}
      className="grid min-w-0 gap-2 text-xs [overflow-wrap:anywhere]"
    >
      <div className="flex items-center justify-between">
        <h3 className="font-medium">{t.conditions}</h3>
        {advanced && (
          <span className="text-xs text-muted-foreground">
            {items.length} / 5
          </span>
        )}
      </div>
      {preview?.issue && (
        <p
          role="alert"
          id={issueId}
          className={cn(
            "text-xs",
            blocked ? "text-destructive" : "text-[var(--badge-warning-fg)]"
          )}
        >
          {preview.issue === "contradictory"
            ? t.contradictory
            : t.always + " " + (blocked ? t.blocked : t.allows)}
        </p>
      )}
      {advanced ? (
        <>
          {value.event && (
            <>
              <div className="rounded-xl border bg-muted/25">
                {row(value.event, null, "condition.event")}
              </div>
              <p className="text-xs text-muted-foreground">
                <strong className="mr-2 text-foreground">AND</strong>
                {eventHint(value.event)}
              </p>
            </>
          )}
          {groupView(null, "condition.state")}
        </>
      ) : (
        <>
          {row(items[0], null, "condition")}
          {advancedEnabled && (
            <div className="flex flex-wrap items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="justify-self-start px-1.5 text-(color:--badge-info-fg) hover:text-(color:--badge-info-fg)"
                onClick={() => add(null)}
              >
                <Plus />
                {t.add}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="text-(color:--badge-info-fg)"
                onClick={() => add(null, true)}
              >
                <Plus />
                {t.group}
              </Button>
              {!value.event &&
                negate(false, "C1", () =>
                  onChange(
                    updateLeaf(compact(value), { ...items[0], not: true })
                  )
                )}
            </div>
          )}
        </>
      )}
    </section>
  )
}
