"use client"

import {
  createContext,
  useId,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  List,
  Link2,
  Quote,
  Code,
  Smile,
  Split,
  ChevronDown,
  Hash,
  Sparkles,
} from "lucide-react"
import {
  Plate,
  PlateElement,
  createPlatePlugin,
  usePlateEditor,
  type PlateEditor,
  type PlateElementProps,
} from "platejs/react"
import { useLocalization } from "@/app/lib/i18n/provider"
import { Editor, EditorContainer } from "@/components/ui/editor"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
  PopoverClose,
} from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { InsertMenu } from "./insert-menu"
import { VariableOptions } from "./variable-options"
import {
  isAiVariable,
  type VariableId,
  type VariableOptionsModel,
} from "./catalog"
import {
  toValue,
  fromValue,
  record,
  isPadding,
  token,
  tokenType,
  type Block,
} from "./composer-value"

import { selectedRange, type Span } from "./content-range"
import { variableFor } from "./condition-model"
export { variableFor }
type Insert = (insert: (block: Block) => void) => void
export type ComposerProps = {
  blocks: Block[]
  readOnly: boolean
  onChange: (blocks: Block[]) => void
  onInspect: (index: number) => void
  activeIndex?: number
  issues?: Readonly<Record<number, string>>
  options?: Partial<Record<VariableId, VariableOptionsModel>>
  onInsertAI?: Insert
  onInsertCondition?: (insert: Parameters<Insert>[0], span: Span | null) => void
  inspectLabel?: string
  tokenLabel?: (block: Block) => string
}
const Context = createContext<ComposerProps | null>(null)

function position(editor: PlateEditor, node: unknown) {
  let index = 0
  for (const parent of editor.children) {
    for (const child of parent.children) {
      if (isPadding(child)) continue
      if (child === node) return index
      index++
    }
    index++
  }
  return -1
}

function Token(props: PlateElementProps) {
  const { dictionary } = useLocalization()
  const { telegramComposer: t, telegramCatalog: labels } = dictionary
  const { editor, element } = props
  const {
    activeIndex,
    onInspect,
    inspectLabel,
    tokenLabel,
    options,
    readOnly,
    issues,
  } = useContext(Context)!
  const index = position(editor, element)
  const block = record(element.source) ? element.source : {}
  const field = variableFor(block.field)
  const child =
    tokenLabel &&
    block.type === "GROUP" &&
    Array.isArray(block.blocks) &&
    block.blocks.length === 1
      ? block.blocks[0]
      : null
  const inline =
    block.type === "DATA" || (record(child) && child.type === "DATA")
  const Icon = inline ? Hash : block.type === "GROUP" ? Split : Sparkles
  const label =
    tokenLabel && (block.type === "GROUP" || block.type === "AI")
      ? tokenLabel(block)
      : field
        ? labels.names[field]
        : typeof block.name === "string"
          ? block.name
          : inline
            ? t.data
            : block.type === "AI"
              ? labels.ai
              : block.type === "GROUP"
                ? labels.condition
                : t.unknown
  const simple =
    block.type === "DATA" &&
    field &&
    !["V17", "V18", "V19", "V25"].includes(field)
  const current = record(block.options) ? block.options : {}
  const value = Object.fromEntries(
    Object.entries(current).filter(
      (item): item is [string, string] => typeof item[1] === "string"
    )
  )
  const models = field ? (options?.[field] ?? []) : []
  const [open, setOpen] = useState(false)
  const trigger = (
    <Button
      type="button"
      variant={inline ? "ghost" : "outline"}
      size={inline ? "sm" : "default"}
      disabled={readOnly || index < 0}
      data-editor-index={index}
      aria-invalid={!!issues?.[index]}
      className={cn("max-w-full", !inline && "w-full justify-start")}
      onMouseDown={(e) => e.preventDefault()}
      onClick={simple ? undefined : () => onInspect(index)}
    >
      <Icon />
      <span className="truncate">{label}</span>
      <ChevronDown className="ml-auto" />
    </Button>
  )
  return (
    <PlateElement
      {...props}
      as="span"
      attributes={{ ...props.attributes, contentEditable: false }}
      className={cn(
        "max-w-full rounded-md align-middle",
        inline
          ? "mx-0.5 inline-block bg-(--badge-info-bg) text-(color:--badge-info-fg)"
          : "my-5 block",
        (activeIndex === index || open) && "ring-2 ring-ring"
      )}
    >
      {props.children}
      {block.condition && (
        <span className="block border-l-2 px-2 text-xs text-muted-foreground">
          {t.conditional}
        </span>
      )}
      {simple && field ? (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger render={trigger} />
          <PopoverContent className="max-h-[min(80dvh,var(--available-height))] max-w-[calc(100vw-2rem)] overflow-auto">
            <VariableOptions
              dictionary={dictionary}
              id={field}
              options={models}
              value={value}
              disabled={readOnly}
              onChange={(next) => {
                const at = editor.api.findPath(element)
                if (readOnly || !at || editor.api.node(at)?.[0] !== element)
                  return
                const updated = { ...current, ...next }
                for (const { key } of models)
                  if (Object.hasOwn(value, key) && !Object.hasOwn(next, key))
                    delete updated[key]
                const source = { ...block }
                if (Object.keys(updated).length) source.options = updated
                else delete source.options
                editor.tf.setNodes({ source }, { at })
              }}
            />
            {inspectLabel && (
              <PopoverClose
                render={
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => onInspect(index)}
                  />
                }
              >
                {inspectLabel}
              </PopoverClose>
            )}
            <PopoverClose render={<Button type="button" variant="outline" />}>
              {labels.close}
            </PopoverClose>
          </PopoverContent>
        </Popover>
      ) : (
        trigger
      )}
      {issues?.[index] && (
        <span role="alert" className="block text-xs text-destructive">
          {issues[index]}
        </span>
      )}
    </PlateElement>
  )
}
export const ComposerTokenPlugin = createPlatePlugin({
  key: tokenType,
  node: { isElement: true, isInline: true, isVoid: true },
}).withComponent(Token)
const tools = {
  bold: Bold,
  italic: Italic,
  underline: Underline,
  strike: Strikethrough,
  list: List,
  quote: Quote,
  code: Code,
}
const emoji = [
  "📈",
  "📉",
  "📊",
  "🎯",
  "🟢",
  "🔴",
  "⚠️",
  "✅",
  "💡",
  "🔥",
  "😀",
  "👍",
]

function isContentCard(block: unknown) {
  return record(block) && (block.type === "DATA" || block.type === "AI")
}

export function insertToken(editor: PlateEditor, block: Block) {
  editor.tf.insertNodes(token(block), { select: true })
  // Slate pads adjacent inline tokens with an empty text leaf. Only fill
  // padding touching the new card, leaving authored text and old pairs intact.
  if (isContentCard(block) && editor.selection) {
    const [row, index] = editor.selection.focus.path
    const children = editor.children[row].children
    for (const direction of [-1, 1]) {
      const gap = index + direction
      const neighbor = children[gap + direction]
      if (
        neighbor?.type === tokenType &&
        isContentCard(neighbor.source) &&
        isPadding(children[gap])
      ) {
        editor.tf.insertText(" ", { at: { path: [row, gap], offset: 0 } })
      }
    }
  }
  editor.tf.move()
}

// A slash within a pair, date or URL is literal text.
export function opensCatalog(editor: PlateEditor) {
  if (!editor.selection) return true
  if (!editor.api.isCollapsed()) return false
  const focus = editor.selection.focus
  const anchor = editor.api.before(focus)
  return (
    !anchor ||
    anchor.path[0] !== focus.path[0] ||
    !/\S$/.test(editor.api.string({ anchor, focus }))
  )
}

export function TemplateComposer(props: ComposerProps) {
  const { blocks, onChange, readOnly, onInsertAI, onInsertCondition } = props
  const { dictionary } = useLocalization()
  const t = dictionary.telegramComposer
  const issueId = useId()
  const textIssues = Object.entries(props.issues ?? {}).filter(
    ([index, message]) => {
      const block = blocks[Number(index)]
      return !!message && record(block) && block.type === "TEXT"
    }
  )
  const [open, setOpen] = useState(false)
  const [linkOpen, setLinkOpen] = useState(false)
  const [url, setUrl] = useState("")
  const [invalid, setInvalid] = useState(false)
  const editor = usePlateEditor({
    plugins: [ComposerTokenPlugin],
    value: toValue(blocks),
  })
  const last = useRef(blocks)
  const ids = useRef(new Map<string, string>())
  const selection = useRef(editor.selection)
  useLayoutEffect(() => {
    if (
      blocks === last.current ||
      JSON.stringify(blocks) === JSON.stringify(last.current)
    )
      return
    last.current = blocks
    const current = editor.selection ?? selection.current
    const next = toValue(blocks)
    editor.tf.reset()
    editor.tf.withoutSaving(() => editor.tf.setValue(next))
    if (
      current &&
      [current.anchor, current.focus].every((p) => {
        const node = next[p.path[0]]?.children[p.path[1]]
        return typeof node?.text === "string" && p.offset <= node.text.length
      })
    )
      editor.tf.select(current)
    selection.current = editor.selection
  }, [blocks, editor])
  function restore() {
    if (!editor.selection)
      editor.tf.select(selection.current ?? editor.api.end([])!)
  }
  function focus() {
    if (readOnly) return
    restore()
    editor.tf.focus()
  }
  function insert(block: Block) {
    if (readOnly) return
    restore()
    insertToken(editor, block)
  }
  function variable(id: VariableId) {
    insert({
      id: crypto.randomUUID(),
      type: isAiVariable(id) ? "AI" : "DATA",
      field: id,
    })
  }
  function applyLink() {
    if (readOnly) return
    const address = url.trim()
    if (
      !URL.canParse(address) ||
      !/^https?:\/\/[^/\s]/i.test(address) ||
      /[\s\\]|%(?![a-f\d]{2})/i.test(address)
    ) {
      setInvalid(true)
      return
    }
    restore()
    if (editor.api.isCollapsed()) {
      editor.tf.addMarks({ link: address })
      editor.tf.insertText(address)
      editor.tf.removeMarks("link")
    } else editor.tf.addMarks({ link: address })
    setLinkOpen(false)
  }
  return (
    <Context.Provider value={props}>
      <Plate
        editor={editor}
        readOnly={readOnly}
        onSelectionChange={({ selection: next }) => {
          if (next) selection.current = next
        }}
        onValueChange={({ value }) => {
          if (readOnly) return
          const next = fromValue(value, ids.current)
          if (JSON.stringify(next) === JSON.stringify(last.current)) return
          last.current = next
          onChange(next)
        }}
      >
        <section className="flex h-full min-h-0 min-w-0 flex-1 flex-col rounded-xl border">
          <div
            role="group"
            aria-label={t.body}
            className="flex flex-wrap items-center gap-0.5 border-b p-2 md:p-3"
          >
            <InsertMenu
              dictionary={dictionary}
              open={open}
              disabled={readOnly}
              onOpenChange={setOpen}
              onInsert={variable}
              returnFocus={focus}
              onCustomAI={onInsertAI ? () => onInsertAI(insert) : undefined}
              onCondition={
                onInsertCondition
                  ? () =>
                      onInsertCondition(
                        insert,
                        selectedRange(
                          editor.children,
                          editor.selection ?? selection.current
                        )
                      )
                  : undefined
              }
            />
            {(Object.keys(tools) as (keyof typeof tools)[]).map((key) => {
              const Icon = tools[key]
              return (
                <Button
                  key={key}
                  type="button"
                  aria-label={t[key]}
                  title={t[key]}
                  variant="ghost"
                  size="icon-sm"
                  disabled={readOnly}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    restore()
                    editor.tf.toggleMark(
                      key,
                      key === "list" ? { remove: "numbered" } : undefined
                    )
                    focus()
                  }}
                >
                  <Icon />
                </Button>
              )
            })}
            <Popover
              open={linkOpen}
              onOpenChange={(next) => {
                setLinkOpen(next)
                setInvalid(false)
                const current = editor.api.mark("link")
                setUrl(typeof current === "string" ? current : "")
              }}
            >
              <PopoverTrigger
                render={
                  <Button
                    type="button"
                    disabled={readOnly}
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t.link}
                    title={t.link}
                  />
                }
              >
                <Link2 />
              </PopoverTrigger>
              <PopoverContent
                finalFocus={() => {
                  focus()
                  return false
                }}
              >
                <Input
                  type="url"
                  aria-label={t.url}
                  placeholder={t.placeholder}
                  aria-invalid={invalid}
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      applyLink()
                    }
                  }}
                />
                {invalid && (
                  <p role="alert" className="text-destructive">
                    {t.invalid}
                  </p>
                )}
                <Button type="button" disabled={readOnly} onClick={applyLink}>
                  {t.insert}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={readOnly}
                  onClick={() => {
                    restore()
                    editor.tf.removeMarks("link")
                    setLinkOpen(false)
                  }}
                >
                  {t.unlink}
                </Button>
              </PopoverContent>
            </Popover>
            <Popover>
              <PopoverTrigger
                render={
                  <Button
                    type="button"
                    disabled={readOnly}
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t.emoji}
                    title={t.emoji}
                  />
                }
              >
                <Smile />
              </PopoverTrigger>
              <PopoverContent
                className="grid w-fit grid-cols-4"
                finalFocus={() => {
                  focus()
                  return false
                }}
              >
                {emoji.map((symbol) => (
                  <PopoverClose
                    key={symbol}
                    render={
                      <Button
                        type="button"
                        disabled={readOnly}
                        variant="ghost"
                        size="icon"
                      />
                    }
                    onClick={() => {
                      if (!readOnly) {
                        restore()
                        editor.tf.insertText(symbol)
                      }
                    }}
                  >
                    {symbol}
                  </PopoverClose>
                ))}
              </PopoverContent>
            </Popover>
            {onInsertCondition && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t.condition}
                disabled={readOnly}
                onClick={() =>
                  onInsertCondition(
                    insert,
                    selectedRange(
                      editor.children,
                      editor.selection ?? selection.current
                    )
                  )
                }
              >
                <Split />
              </Button>
            )}
          </div>
          {textIssues.length > 0 && (
            <div
              id={issueId}
              role="alert"
              className="max-h-28 overflow-y-auto p-3 text-xs text-destructive"
            >
              {textIssues.map(([index, message]) => (
                <p key={index}>{message}</p>
              ))}
            </div>
          )}
          <EditorContainer className="min-h-0 flex-1 overflow-y-auto">
            <Editor
              data-composer-body=""
              aria-invalid={textIssues.length > 0}
              aria-describedby={textIssues.length ? issueId : undefined}
              variant="none"
              className="p-4 text-sm leading-7 [overflow-wrap:anywhere] [counter-reset:template-list] md:p-6"
              aria-label={t.body}
              placeholder={t.hint}
              renderLeaf={({ attributes, children, leaf, text }) => {
                const index = textIssues.length ? position(editor, text) : -1
                const error = props.issues?.[index]
                return (
                  <span
                    {...attributes}
                    data-editor-text={error ? index : undefined}
                    title={
                      typeof leaf.link === "string" ? leaf.link : undefined
                    }
                    className={cn(
                      !!leaf.bold && "font-bold",
                      !!leaf.italic && "italic",
                      !!leaf.underline && "underline",
                      !!leaf.strike && "line-through",
                      !!leaf.quote && "border-l-2 pl-2 text-muted-foreground",
                      !!leaf.code && "rounded bg-muted px-1 font-mono",
                      !!leaf.list && "before:content-['•_']",
                      !!leaf.numbered &&
                        "[counter-increment:template-list] before:content-[counter(template-list)_'._']",
                      !!leaf.link && "text-brand underline",
                      error &&
                        "underline decoration-destructive decoration-wavy"
                    )}
                  >
                    {children}
                  </span>
                )
              }}
              onKeyDownCapture={(e) => {
                if (
                  readOnly ||
                  e.nativeEvent.isComposing ||
                  e.currentTarget !== e.target
                )
                  return
                if (
                  e.key === "/" &&
                  !e.ctrlKey &&
                  !e.metaKey &&
                  !e.altKey &&
                  opensCatalog(editor)
                ) {
                  e.preventDefault()
                  e.stopPropagation()
                  setOpen(true)
                }
                if (e.key === "Enter") {
                  e.preventDefault()
                  e.stopPropagation()
                  if (editor.api.mark("list") || editor.api.mark("numbered"))
                    editor.tf.insertBreak()
                  else editor.tf.insertText("\n")
                }
              }}
              onPaste={(e) => {
                e.preventDefault()
                if (!readOnly)
                  editor.tf.insertText(e.clipboardData.getData("text/plain"))
              }}
              onDrop={(e) => e.preventDefault()}
            />
          </EditorContainer>
          <div className="flex flex-wrap items-center justify-between gap-1 border-t p-3">
            <span className="text-xs text-muted-foreground">{t.hint}</span>
            {onInsertCondition && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={readOnly}
                onClick={() =>
                  onInsertCondition(
                    insert,
                    selectedRange(
                      editor.children,
                      editor.selection ?? selection.current
                    )
                  )
                }
              >
                <Split />
                {t.condition}
              </Button>
            )}
          </div>
        </section>
      </Plate>
    </Context.Provider>
  )
}
