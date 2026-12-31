"use client"

import { useState } from "react"
import { useLocalization } from "@/app/lib/i18n/provider"
import type { TemplateVariable } from "@/app/lib/telegram/templates"
import { Button } from "@/components/ui/button"
import { TemplateEditor, type TemplateEditorProps } from "./template-editor"
import { AiFields, NewAiFields, WritingStyleFields } from "./ai-fields"
import { aiPosition, type AiState } from "./ai-model"
import { ConditionPanel } from "./condition-panel"
import { variableFor } from "./condition-model"
import { record, type Block } from "./composer-value"
import { partition, tokenRange, type Scope, type Span } from "./content-range"

type Props = Omit<
  TemplateEditorProps,
  "authoring" | "onWritingStyle" | "renderProperties"
> & {
  style: string
  onStyle: (style: string) => void
  variables: readonly TemplateVariable[]
  states?: Readonly<Record<string, AiState>>
}
type Panel =
  | { kind: "style" }
  | ({ snapshot: string } & (
      | { kind: "ai"; insert: (block: Block) => void }
      | {
          kind: "condition"
          key: string
          scope: Scope
          parts: ReturnType<typeof partition>
          index?: number
          missingOnly: boolean
        }
    ))

export function TemplateAuthoring({
  style,
  onStyle,
  variables,
  states,
  ...props
}: Props) {
  const { dictionary } = useLocalization()
  const {
    telegramCondition: t,
    telegramScope: s,
    telegramCatalog: catalog,
  } = dictionary
  const [panel, setPanel] = useState<Panel | null>(null)
  const {
    value: { blocks },
    readOnly,
    onChange,
  } = props
  const close = () => setPanel(null)
  const common = { blocks, readOnly, variables }
  function show(
    span: Span | null,
    scope: Scope,
    index?: number,
    missingOnly = false
  ) {
    if (readOnly) return
    setPanel({
      kind: "condition",
      key: crypto.randomUUID(),
      scope,
      parts: span && partition(blocks, span, scope),
      index,
      missingOnly,
      snapshot: JSON.stringify(blocks),
    })
  }
  function label(b: Block): string {
    if (!record(b)) return ""
    const source =
      b.type === "AI" && typeof b.id === "string" && b.contentId
        ? (aiPosition(blocks, b.id)?.owner ?? b)
        : b
    const id = variableFor(source.field)
    if (id) return catalog.names[id]
    if (typeof b.text === "string") return b.text
    if (typeof source.name === "string" && source.name.trim())
      return source.name
    if (Array.isArray(b.blocks)) return b.blocks.map(label).join("")
    return b.type === "AI" ? catalog.ai : catalog.condition
  }
  function properties(index: number, dismiss: () => void) {
    const block = blocks[index]
    if (!record(block) || typeof block.id !== "string") return null
    function open(scope: Scope, missing = false) {
      dismiss()
      show(tokenRange(blocks, index), scope, index, missing)
    }
    return (
      <div className="grid min-w-0 gap-4">
        {block.type === "AI" && (
          <AiFields
            {...common}
            key={block.id}
            positionId={block.id}
            states={states}
            onChange={(next) => {
              if (!readOnly) onChange({ blocks: next })
            }}
          />
        )}
        <Button
          type="button"
          variant="outline"
          disabled={readOnly}
          onClick={() => open("item")}
        >
          {t.title}
        </Button>
        <div className="flex flex-wrap gap-2">
          {(["line", "paragraph"] as const).map((scope) => (
            <Button
              type="button"
              key={scope}
              variant="secondary"
              disabled={readOnly}
              onClick={() => open(scope)}
            >
              {catalog.condition} · {s[scope]}
            </Button>
          ))}
        </div>
        {(block.type === "AI" || block.type === "DATA") && (
          <Button
            type="button"
            variant="outline"
            disabled={readOnly}
            onClick={() => open("item", true)}
          >
            {t.missingTitle}
          </Button>
        )}
      </div>
    )
  }
  function settings(): TemplateEditorProps["authoring"] {
    if (!panel) return
    if (panel.kind === "style")
      return {
        title: dictionary.telegramEditor.style,
        onClose: close,
        body: (
          <WritingStyleFields
            value={style}
            readOnly={readOnly}
            onChange={onStyle}
          />
        ),
      }
    const stale = panel.snapshot !== JSON.stringify(blocks)
    const disabled = readOnly || stale
    const warning = stale && (
      <p role="alert" className="text-sm text-destructive">
        {s.stale}
      </p>
    )
    if (panel.kind === "ai")
      return {
        title: catalog.ai,
        onClose: close,
        hideDone: true,
        body: (
          <>
            {warning}
            <NewAiFields
              {...common}
              readOnly={disabled}
              onInsert={(block) => {
                if (disabled) return
                panel.insert(block)
                close()
              }}
            />
          </>
        ),
      }
    const { parts, index, scope, missingOnly } = panel
    const title = missingOnly ? t.missingTitle : t.title
    if (!parts) return { title, onClose: close, body: <p>{s.empty}</p> }
    return {
      title,
      onClose: close,
      index,
      hideDone: true,
      body: (
        <div className="grid min-w-0 gap-4">
          {warning}
          <mark className="max-h-24 overflow-auto rounded-md bg-muted p-2 text-sm wrap-anywhere whitespace-pre-wrap text-foreground">
            {parts.selected.map(label).join("")}
          </mark>
          <ConditionPanel
            key={panel.key}
            hideHeader
            dictionary={dictionary}
            blocks={blocks}
            selected={parts.selected}
            scope={scope}
            missingOnly={missingOnly}
            disabled={disabled}
            onClose={close}
            onSave={(replacement) => {
              if (disabled) return
              onChange({
                blocks: [...parts.before, ...replacement, ...parts.after],
              })
              close()
            }}
          />
        </div>
      ),
    }
  }
  return (
    <TemplateEditor
      {...props}
      authoring={settings()}
      onWritingStyle={() => setPanel({ kind: "style" })}
      renderProperties={properties}
      composer={{
        ...props.composer,
        inspectLabel: dictionary.telegramEditor.properties,
        tokenLabel: label,
        onInsertAI: (insert) =>
          setPanel({ kind: "ai", insert, snapshot: JSON.stringify(blocks) }),
        onInsertCondition: (_, span) =>
          show(span, span?.start === span?.end ? "line" : "item"),
      }}
    />
  )
}
