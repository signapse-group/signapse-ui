"use client"

import { useState } from "react"
import { ArrowUp, ArrowDown, Check, Plus, X } from "lucide-react"
import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { record, type Block } from "./composer-value"
import { variableIds } from "./catalog"
import {
  conditionField,
  comparisonValues,
  aiSources,
  completeRule,
  variableFor,
  conditionDraft,
  dailyField,
  starterOperand,
  replacement,
  changeFallback,
  type NodeFields,
} from "./condition-model"

type Labels = Dictionary["telegramCondition"]
type Option = { value: string; label: string }
type Props = {
  dictionary: Pick<Dictionary, "telegramCondition" | "telegramCatalog">
  selected: Block[]
  blocks: Block[]
  onSave: (replacement: Block[]) => void
  onClose: () => void
  missingOnly?: boolean
  disabled?: boolean
  scope?: "item" | "line" | "paragraph"
  hideHeader?: boolean
  value?: NodeFields
  onDraft?: (draft: NodeFields) => void
}

function options(t: Labels, codes: readonly string[]) {
  return codes.map((value) => ({
    value,
    label: Object.hasOwn(t.codes, value)
      ? t.codes[value as keyof Labels["codes"]]
      : t.unknown,
  }))
}

function Picker({
  label,
  value,
  items,
  placeholder,
  onChange,
  wide = false,
  disabled,
}: {
  label: string
  value: Block | undefined
  items: Option[]
  placeholder: string
  onChange: (value: string) => void
  wide?: boolean
  disabled?: boolean
}) {
  const selected = items.find((item) => item.value === value)
  return (
    <Select
      items={items}
      value={selected?.value ?? null}
      disabled={disabled}
      onValueChange={(next) => {
        if (next !== null) onChange(next)
      }}
    >
      <SelectTrigger
        aria-label={label}
        className={wide ? "w-full" : "max-w-full"}
      >
        <SelectValue placeholder={placeholder} className="truncate" />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function Rule({
  t,
  condition,
  sources,
  onChange,
  disabled,
}: {
  t: Labels
  condition: Block | undefined
  sources: Option[]
  onChange: (rule: NodeFields) => void
  disabled: boolean
}) {
  const rule = record(condition) ? condition : {}
  const field = typeof rule.field === "string" ? conditionField(rule.field) : ""
  const values = comparisonValues(field)
  const comparing = rule.operator === "EQUALS" || rule.operator === "NOT_EQUALS"
  const operators = ["PRESENT", "ABSENT"]
  if (values) operators.push("EQUALS", "NOT_EQUALS")
  return (
    <>
      <Picker
        label={t.field}
        value={field}
        items={sources}
        placeholder={field ? t.unknown : t.choose}
        wide
        disabled={disabled}
        onChange={(field) => onChange({ field, operator: "PRESENT" })}
      />
      <div className="flex flex-wrap gap-2">
        <Picker
          label={t.operator}
          value={rule.operator}
          items={options(t, operators)}
          placeholder={t.unknown}
          disabled={disabled}
          onChange={(operator) => {
            const next: NodeFields = { ...rule, operator }
            if (operator === "PRESENT" || operator === "ABSENT")
              delete next.value
            onChange(next)
          }}
        />
        {comparing &&
          values &&
          (values.length ? (
            <Picker
              label={t.value}
              value={rule.value}
              items={options(t, values)}
              placeholder={rule.value ? t.unknown : t.selectValue}
              disabled={disabled}
              onChange={(value) => onChange({ ...rule, value })}
            />
          ) : (
            <Input
              aria-label={t.value}
              placeholder={t.symbol}
              disabled={disabled}
              value={typeof rule.value === "string" ? rule.value : ""}
              onChange={(event) =>
                onChange({ ...rule, value: event.target.value })
              }
            />
          ))}
      </div>
    </>
  )
}

function BranchText({
  blocks,
  t,
  label,
  onChange,
  disabled,
}: {
  blocks: Block | undefined
  t: Labels
  label: string
  onChange: (blocks: Block[]) => void
  disabled: boolean
}) {
  const first = Array.isArray(blocks) ? blocks[0] : undefined
  if (
    blocks &&
    (!Array.isArray(blocks) ||
      blocks.length > 1 ||
      (blocks.length === 1 && (!record(first) || first.type !== "TEXT")))
  )
    return <p className="text-xs text-muted-foreground">{t.rich}</p>
  const original = record(first) ? first : null
  return (
    <Textarea
      rows={1}
      className="min-h-8"
      aria-label={label}
      placeholder={t.empty}
      value={typeof original?.text === "string" ? original.text : ""}
      disabled={disabled}
      onChange={(event) => {
        const text = event.target.value
        onChange(
          text
            ? [
                {
                  ...(original ?? { type: "TEXT", id: crypto.randomUUID() }),
                  text,
                },
              ]
            : []
        )
      }}
    />
  )
}

export function ConditionPanel({
  dictionary,
  selected,
  blocks,
  onSave,
  onClose,
  missingOnly = false,
  disabled = false,
  scope = "item",
  hideHeader = false,
  value,
  onDraft,
}: Props) {
  const { telegramCondition: t, telegramCatalog: catalog } = dictionary
  const [local, setLocal] = useState(() =>
    conditionDraft(selected, missingOnly)
  )
  const draft = value ?? local
  const setDraft = onDraft ?? setLocal
  const original =
    selected.length === 1 && record(selected[0]) ? selected[0] : null
  const group = draft.type === "GROUP"
  const daily = dailyField(draft)
  const privateSource = starterOperand(draft)
  const directDaily =
    !!daily && record(draft.condition) && draft.condition.field === daily
  const inlineOnly = directDaily || !!privateSource
  const branches = Array.isArray(draft.branches) ? draft.branches : []
  const hasAlternatives = branches.length > 0 || !!draft.otherwise
  const sources: Option[] = variableIds.map((id) => ({
    value: id,
    label: catalog.names[id] + (id === "V12" || id === "V13" ? " · H4" : ""),
  }))
  for (const [value, item] of aiSources(blocks)) {
    const variable = variableFor(item.field)
    const name =
      typeof item.name === "string" && item.name.trim()
        ? item.name
        : variable
          ? catalog.names[variable]
          : catalog.ai
    sources.push({
      value,
      label: name + " · " + (sources.length - variableIds.length + 1),
    })
  }
  const primarySources = privateSource
    ? [
        { value: privateSource, label: t.starterSource },
        ...sources.filter((source) => source.value !== privateSource),
      ]
    : daily
      ? sources.flatMap((source) =>
          source.value === daily
            ? hasAlternatives
              ? []
              : [{ value: daily, label: catalog.names[daily] + " · D1" }]
            : [source]
        )
      : sources
  function updateBranches(next: Block[]) {
    const changed = { ...draft }
    if (next.length) changed.branches = next
    else delete changed.branches
    setDraft(changed)
  }
  function move(index: number, delta: number) {
    const next = branches.slice()
    const [branch] = next.splice(index, 1)
    next.splice(index + delta, 0, branch)
    updateBranches(next)
  }
  const missing =
    draft.onMissing ??
    (draft.fallback != null ? "TEXT" : missingOnly ? "DEFAULT" : "HIDE")
  const missingOptions = options(
    t,
    group
      ? ["HIDE", "TEXT"]
      : ["DEFAULT", "HIDE", "HIDE_LINE", "HIDE_PARAGRAPH", "TEXT"]
  )
  if (group) missingOptions[0].label = t.hideGroup
  const valid = (condition: Block | undefined) =>
    record(condition) &&
    completeRule(condition) &&
    primarySources.some(
      (source) =>
        typeof condition.field === "string" &&
        source.value === conditionField(condition.field)
    )
  const incomplete =
    (!missingOnly &&
      (!valid(draft.condition) ||
        branches.some(
          (branch) => !record(branch) || !valid(branch.condition)
        ))) ||
    (missing === "TEXT" &&
      (typeof draft.fallback !== "string" || !draft.fallback.trim()))
  const title = missingOnly ? t.missingTitle : t.title
  const canSave =
    !disabled &&
    selected.length > 0 &&
    (!missingOnly || original?.type === "DATA" || original?.type === "AI")
  const canRemove = !!original?.condition && !missingOnly
  return (
    <section
      aria-label={title}
      className="flex h-full min-h-0 min-w-0 flex-col gap-3 text-sm"
    >
      {!hideHeader && (
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">{title}</h2>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={t.close}
            onClick={onClose}
          >
            <X />
          </Button>
        </div>
      )}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-1">
        <p className="text-xs text-muted-foreground">{t[scope]}</p>
        {!missingOnly && (
          <>
            <div className="grid min-w-0 gap-3 rounded-lg bg-muted p-4">
              <Rule
                t={t}
                sources={primarySources}
                condition={draft.condition}
                disabled={disabled}
                onChange={(condition) => setDraft({ ...draft, condition })}
              />
            </div>
            {branches.map((raw, index) => {
              const branch = record(raw) ? raw : {}
              const patch = (part: NodeFields) =>
                updateBranches(
                  branches.map((item, i) =>
                    index === i ? { ...branch, ...part } : item
                  )
                )
              return (
                <div
                  key={index}
                  role="group"
                  aria-label={t.branch + " " + (index + 1)}
                  className="grid min-w-0 gap-3 rounded-lg bg-muted p-4"
                >
                  <div className="flex items-center gap-1">
                    <span className="me-auto font-medium">{t.branch}</span>
                    {branches.length > 1 && (
                      <>
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          aria-label={t.up}
                          disabled={disabled || index === 0}
                          onClick={() => move(index, -1)}
                        >
                          <ArrowUp />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          aria-label={t.down}
                          disabled={disabled || index === branches.length - 1}
                          onClick={() => move(index, 1)}
                        >
                          <ArrowDown />
                        </Button>
                      </>
                    )}
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      aria-label={t.remove}
                      disabled={disabled}
                      onClick={() =>
                        updateBranches(branches.filter((_, i) => i !== index))
                      }
                    >
                      <X />
                    </Button>
                  </div>
                  <Rule
                    t={t}
                    sources={sources}
                    condition={branch.condition}
                    disabled={disabled}
                    onChange={(condition) => patch({ condition })}
                  />
                  <BranchText
                    t={t}
                    blocks={branch.blocks}
                    disabled={disabled}
                    label={t.branchText}
                    onChange={(blocks) => patch({ blocks })}
                  />
                </div>
              )
            })}
            {inlineOnly && (
              <p className="text-xs text-muted-foreground">
                {privateSource ? t.starterHint : t.daily}
              </p>
            )}
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={disabled || inlineOnly}
              onClick={() =>
                updateBranches([
                  ...branches,
                  { condition: { field: "", operator: "PRESENT" }, blocks: [] },
                ])
              }
            >
              <Plus />
              {t.branch}
            </Button>
            <div className="grid gap-2">
              <span className="text-xs text-muted-foreground">
                {t.otherwise}
              </span>
              <BranchText
                t={t}
                blocks={draft.otherwise}
                label={t.otherwise}
                disabled={disabled || inlineOnly}
                onChange={(otherwise) => {
                  const next = { ...draft }
                  if (otherwise.length) next.otherwise = otherwise
                  else delete next.otherwise
                  setDraft(next)
                }}
              />
            </div>
          </>
        )}
        <details open={missingOnly || undefined} className="space-y-3">
          <summary className="w-fit cursor-pointer rounded-lg border px-3 py-2 font-medium">
            {t.advanced}
          </summary>
          {!missingOnly && (
            <p className="text-xs text-muted-foreground">{t.hint}</p>
          )}
          <Picker
            label={t.missing}
            value={missing}
            items={missingOptions}
            placeholder={t.unknown}
            disabled={disabled}
            wide
            onChange={(mode) => setDraft(changeFallback(draft, mode))}
          />
          {missing === "TEXT" && (
            <Textarea
              aria-label={t.fallback}
              placeholder={t.fallback}
              disabled={disabled}
              value={typeof draft.fallback === "string" ? draft.fallback : ""}
              onChange={(event) =>
                setDraft({ ...draft, fallback: event.target.value })
              }
            />
          )}
          {missing === "HIDE_LINE" && (
            <p className="text-xs text-muted-foreground">{t.hideLine}</p>
          )}
          {missing === "HIDE_PARAGRAPH" && (
            <p className="text-xs text-muted-foreground">{t.hideParagraph}</p>
          )}
        </details>
        {incomplete && (
          <p role="status" className="text-xs text-muted-foreground">
            {t.incomplete}
          </p>
        )}
        {canRemove && (branches.length > 0 || !!draft.otherwise) && (
          <p className="text-xs text-muted-foreground">{t.lose}</p>
        )}
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        {canRemove && (
          <Button
            type="button"
            variant="outline"
            disabled={disabled}
            onClick={() => {
              if (original.type === "GROUP" && Array.isArray(original.blocks))
                onSave(original.blocks)
              else {
                const copy = { ...original }
                delete copy.condition
                onSave([copy])
              }
            }}
          >
            {t.clear}
          </Button>
        )}
        <Button
          type="button"
          disabled={!canSave || (inlineOnly && hasAlternatives)}
          onClick={() => onSave(replacement(draft, missingOnly, original))}
        >
          <Check />
          {missingOnly ? t.saveMissing : t.save}
        </Button>
      </div>
    </section>
  )
}
