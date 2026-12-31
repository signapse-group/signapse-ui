"use client"

import { useState } from "react"
import { Check, X } from "lucide-react"
import { useLocalization } from "@/app/lib/i18n/provider"
import type { TemplateVariable } from "@/app/lib/telegram/templates"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { marks, type Block } from "./composer-value"
import { isVariableId } from "./catalog"
import {
  aiPosition,
  allowedData,
  definitionIssue,
  detachAi,
  editAi,
  formatAi,
  legacySources,
  reusableAi,
  reuseAi,
  sourceSelection,
  type AiNode,
  type AiState,
} from "./ai-model"

type Common = {
  blocks: Block[]
  variables: readonly TemplateVariable[]
  readOnly: boolean
}
const text = (value: Block) => (typeof value === "string" ? value : "")
const label = "grid min-w-0 gap-1.5 text-xs text-muted-foreground"

export function WritingStyleFields({
  value,
  onChange,
  readOnly,
}: {
  value: string
  onChange: (next: string) => void
  readOnly: boolean
}) {
  const {
    dictionary: { telegramAi: t },
  } = useLocalization()
  return (
    <label className={label}>
      {t.style}
      <Textarea
        className="min-h-32 text-foreground"
        placeholder={t.styleHint}
        value={value}
        readOnly={readOnly}
        onChange={(event) => {
          if (!readOnly) onChange(event.target.value)
        }}
      />
    </label>
  )
}

type Choice = { label: string; value: string }
function Picker({
  title,
  value,
  items,
  disabled,
  onChange,
  placeholder,
}: {
  title: string
  value: string | null
  items: Choice[]
  disabled: boolean
  onChange: (value: string) => void
  placeholder?: string
}) {
  return (
    <div className={label}>
      {title}
      <Select
        items={items}
        disabled={disabled || !items.length}
        value={value}
        onValueChange={(next) => {
          if (next && !disabled) onChange(next)
        }}
      >
        <SelectTrigger aria-label={title} className="w-full text-foreground">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

function DefinitionFields({
  node,
  variables,
  readOnly,
  update,
}: {
  node: AiNode
  variables: readonly TemplateVariable[]
  readOnly: boolean
  update: (patch: Parameters<typeof editAi>[2]) => void
}) {
  const {
    dictionary: { telegramAi: t, telegramCatalog: catalog },
  } = useLocalization()
  const sources = sourceSelection(node)
  const allowed = allowedData(node, variables)
  const refs = Array.isArray(node.references) ? node.references : []
  const issue = definitionIssue(node, variables)
  const legacy = legacySources(node)
  const options = allowed.flatMap(({ id }) =>
    isVariableId(id) && !refs.includes(id)
      ? [{ value: id, label: catalog.names[id] }]
      : []
  )
  return (
    <div className="grid min-w-0 gap-3">
      <label className={label}>
        {t.name}
        <Input
          className="text-foreground"
          value={text(node.name)}
          placeholder={
            isVariableId(node.field) ? catalog.names[node.field] : t.nameHint
          }
          readOnly={readOnly}
          onChange={(e) => update({ name: e.target.value })}
        />
      </label>
      <label className={label}>
        {t.instruction}
        <Textarea
          className="min-h-28 text-foreground"
          value={text(node.instruction)}
          placeholder={t.instructionHint}
          readOnly={readOnly}
          onChange={(e) => update({ instruction: e.target.value })}
        />
      </label>
      <p className="text-xs text-muted-foreground">{t.priority}</p>
      {legacy && <p className="text-xs text-muted-foreground">{t.legacy}</p>}
      <Picker
        title={t.references}
        items={options}
        disabled={readOnly}
        value={null}
        placeholder={t.pick}
        onChange={(id) => {
          if (options.some((o) => o.value === id))
            update({ references: [...refs, id] })
        }}
      />
      {!!refs.length && (
        <div className="flex flex-wrap gap-2">
          {refs.map((ref, i) => {
            const name = isVariableId(ref)
              ? catalog.names[ref]
              : catalog.unknown
            return (
              <Button
                type="button"
                key={i}
                size="sm"
                variant="outline"
                disabled={readOnly}
                aria-invalid={!allowed.some((v) => v.id === ref)}
                aria-label={t.remove + " " + name}
                onClick={() =>
                  update({ references: refs.filter((_, index) => index !== i) })
                }
              >
                {name}
                <X />
              </Button>
            )
          })}
        </div>
      )}
      {issue && (
        <p role="alert" className="text-sm text-destructive">
          {t[issue]}
        </p>
      )}
      <details className="mt-2 min-w-0">
        <summary className="cursor-pointer rounded-lg border bg-muted/40 px-3 py-2 text-xs font-medium">
          {t.advanced}
        </summary>
        <div className="mt-3 grid gap-3">
          <Picker
            title={t.mode}
            items={[
              { value: "auto", label: t.auto },
              { value: "choose", label: t.choose },
            ]}
            value={sources === null ? "auto" : "choose"}
            disabled={readOnly}
            onChange={(mode) =>
              update({ sources: mode === "auto" ? undefined : [] })
            }
          />
          {sources && (
            <div className="grid gap-2">
              {Object.entries(t.sourceNames).map(([id, title]) => (
                <label className="flex items-center gap-2 text-sm" key={id}>
                  <Checkbox
                    checked={sources.includes(id)}
                    disabled={readOnly}
                    onCheckedChange={(checked) =>
                      update({
                        sources: checked
                          ? [...sources, id]
                          : sources.filter((s) => s !== id),
                      })
                    }
                  />
                  {title}
                </label>
              ))}
            </div>
          )}
        </div>
      </details>
    </div>
  )
}

export type AiDraft = { reuse: string; node: AiNode }
export function NewAiFields({
  blocks,
  variables,
  readOnly,
  onInsert,
  value,
  onDraft,
}: Common & {
  onInsert: (block: Block) => void
  value?: AiDraft
  onDraft?: (next: AiDraft) => void
}) {
  const {
    dictionary: { telegramAi: t, telegramCatalog: catalog },
  } = useLocalization()
  const existing = reusableAi(blocks)
  const [local, setLocal] = useState<AiDraft>({
    reuse: "",
    node: {
      type: "AI",
      name: "",
      instruction: "",
    },
  })
  const { node, reuse } = value ?? local
  const update = onDraft ?? setLocal
  return (
    <div className="grid gap-4">
      {existing.size > 0 && (
        <Picker
          title={t.existing}
          disabled={readOnly}
          value={reuse || null}
          placeholder={t.newContent}
          items={[
            { value: "new", label: t.newContent },
            ...Array.from(existing, ([key, owner], index) => ({
              value: "shared:" + key,
              label:
                index +
                1 +
                " · " +
                (text(owner.name) ||
                  (isVariableId(owner.field)
                    ? catalog.names[owner.field]
                    : text(owner.instruction) || catalog.ai)),
            })),
          ]}
          onChange={(choice) =>
            update({ node, reuse: choice === "new" ? "" : choice })
          }
        />
      )}
      {!reuse && (
        <DefinitionFields
          node={node}
          variables={variables}
          readOnly={readOnly}
          update={(patch) => {
            if (readOnly) return
            const next = { ...node }
            for (const [key, value] of Object.entries(patch)) {
              if (value === undefined) delete next[key]
              else next[key] = value
            }
            update({ node: next, reuse })
          }}
        />
      )}
      <Button
        className="justify-self-end"
        type="button"
        disabled={readOnly}
        onClick={() => {
          if (readOnly) return
          if (!reuse) onInsert({ ...node, id: crypto.randomUUID() })
          else {
            const contentId = reuse.slice("shared:".length)
            if (existing.has(contentId))
              onInsert({ type: "AI", id: crypto.randomUUID(), contentId })
          }
        }}
      >
        <Check />
        {t.insert}
      </Button>
    </div>
  )
}

export function AiFields({
  blocks,
  variables,
  readOnly,
  onChange,
  positionId,
  states,
}: Common & {
  positionId: string
  onChange: (blocks: Block[]) => void
  states?: Readonly<Record<string, AiState>>
}) {
  const {
    dictionary: {
      telegramAi: t,
      telegramComposer: composer,
      telegramCatalog: catalog,
    },
  } = useLocalization()
  const target = aiPosition(blocks, positionId)
  if (!target) return <p role="alert">{t.definition}</p>
  const { owner, position, key, shared } = target
  const state = states && Object.hasOwn(states, key) ? states[key] : undefined
  const formats = [
    { value: "PLAIN", label: t.plain },
    ...Object.entries(marks).map(([k, value]) => ({
      value,
      label:
        k === "numbered"
          ? t.numbered
          : composer[k as keyof typeof marks & keyof typeof composer],
    })),
  ]
  return (
    <div className="grid min-w-0 gap-4">
      {state && (
        <p role={state === "FAILED" ? "alert" : "status"} className="text-sm">
          {state === "FAILED"
            ? t.failed
            : state === "MISSING"
              ? t.missing
              : t.available}
        </p>
      )}
      {shared.length > 1 && (
        <p className="text-sm text-muted-foreground">{t.shared}</p>
      )}
      <DefinitionFields
        node={owner}
        variables={variables}
        readOnly={readOnly}
        update={(patch) => {
          if (!readOnly) onChange(editAi(blocks, positionId, patch))
        }}
      />
      <Picker
        title={t.format}
        value={text(position.format) || "PLAIN"}
        items={formats}
        disabled={readOnly}
        onChange={(format) => onChange(formatAi(blocks, positionId, format))}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={readOnly}
          onClick={() => onChange(reuseAi(blocks, positionId))}
        >
          {t.reuse}
        </Button>
        {shared.length > 1 && (
          <Button
            type="button"
            variant="outline"
            disabled={readOnly}
            onClick={() => onChange(detachAi(blocks, positionId, catalog.ai))}
          >
            {t.detach}
          </Button>
        )}
      </div>
    </div>
  )
}
