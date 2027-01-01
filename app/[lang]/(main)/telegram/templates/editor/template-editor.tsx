"use client"

import {
  useId,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react"
import {
  ArrowLeft,
  Ellipsis,
  SlidersHorizontal,
  WandSparkles,
} from "lucide-react"
import { useLocalization } from "@/app/lib/i18n/provider"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import {
  TemplateApply,
  TemplateLengthNotice,
  type ApplyIssue,
  type ApplyProps,
} from "./apply"
import { TemplateComposer, variableFor, type ComposerProps } from "./composer"
import { record, type Block } from "./composer-value"
import {
  BlockSettings,
  PublishingFields,
  SettingsPanel,
  type PublicationSettings,
} from "./editor-settings"

const wideQuery = "(min-width: 1440px)"
function subscribe(listener: () => void) {
  const media = window.matchMedia?.(wideQuery)
  media?.addEventListener("change", listener)
  return () => media?.removeEventListener("change", listener)
}
function wideScreen() {
  return window.matchMedia?.(wideQuery).matches ?? false
}

export type EditorValue = PublicationSettings & {
  name: string
  language: string | null
  blocks: Block[]
}
export type TemplateEditorProps = {
  value: EditorValue
  onChange: (patch: Partial<EditorValue>) => void
  languages: readonly { key: string; label: string }[]
  saveStatus: ReactNode
  readOnly: boolean
  canApply?: boolean
  unsaved: boolean
  scheduleCount: number
  onBack: () => void
  onCopy?: () => void
  onDiscard?: () => void
  onWritingStyle?: () => void
  apply: ApplyProps
  preview: {
    controls?: ReactNode
    asset?: ReactNode
    body: ReactNode
    length?: number
    footer?: ReactNode
  }
  composer?: Pick<
    ComposerProps,
    | "onInsertAI"
    | "onInsertCondition"
    | "options"
    | "inspectLabel"
    | "tokenLabel"
  >
  authoring?: {
    title: string
    body: ReactNode
    hideDone?: boolean
    onClose: () => void
    index?: number
  }
  renderProperties?: (index: number, close: () => void) => ReactNode
}

export function Preview({
  preview,
}: {
  preview: TemplateEditorProps["preview"]
}) {
  const {
    dictionary: { telegramEditor: t },
    formatNumber,
  } = useLocalization()
  return (
    <section className="flex h-full min-h-0 min-w-0 flex-col gap-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{t.telegramPreview}</h2>
        {preview.asset}
      </div>
      {preview.controls}
      <div className="min-h-0 flex-1 overflow-y-auto rounded-xl bg-muted/50 p-3 wrap-anywhere">
        {preview.body ?? t.previewEmpty}
      </div>
      {preview.length !== undefined && (
        <>
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            {t.length}
            <Badge variant="secondary">
              {formatNumber(preview.length)} / {formatNumber(4000)}
            </Badge>
          </div>
          <TemplateLengthNotice length={preview.length} />
        </>
      )}
      {preview.footer && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
          {preview.footer}
        </div>
      )}
    </section>
  )
}

// This component edits a view of the draft. The owner supplies a fresh value
// per edit and keeps the session mounted across tabs, inspection and validation.
export function TemplateEditor({
  value,
  onChange,
  languages,
  saveStatus,
  readOnly,
  canApply = true,
  unsaved,
  scheduleCount,
  onBack,
  onCopy,
  onDiscard,
  onWritingStyle,
  apply,
  preview,
  composer,
  renderProperties,
  authoring,
}: TemplateEditorProps) {
  const { dictionary, formatMessage, formatNumber } = useLocalization()
  const t = dictionary.telegramEditor
  const wide = useSyncExternalStore(subscribe, wideScreen, () => false)
  const root = useRef<HTMLDivElement>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  const languageInput = useRef<HTMLButtonElement>(null)
  const advanced = useRef<HTMLButtonElement>(null)
  const styleTrigger = useRef<HTMLButtonElement>(null)
  const lastAuthoring = useRef(authoring)
  useEffect(() => {
    const previous = lastAuthoring.current
    lastAuthoring.current = authoring
    if (!previous || authoring) return
    const frame = requestAnimationFrame(() => {
      if (previous.title === t.style) styleTrigger.current?.focus()
      else focusBlock(previous.index ?? -1)
    })
    return () => cancelAnimationFrame(frame)
  }, [authoring, t.style])
  const [tab, setTab] = useState("write")
  const [languageChanged, setLanguageChanged] = useState(false)
  const [panel, setPanel] = useState<"advanced" | { id: string } | null>(null)
  const [review, setReview] = useState<{
    key: string
    issues: ApplyIssue[]
  } | null>(null)
  const issues =
    review?.key === apply.draftKey
      ? review.issues.filter((issue) => issue.severity === "error")
      : []
  const errors = (target: string) =>
    issues
      .filter((issue) => issue.target === target)
      .map((issue) => issue.message)
      .join(" ")
  const nameError = errors("name")
  const languageError = errors("language")
  const issueId = useId()
  const activeIndex =
    panel && panel !== "advanced"
      ? value.blocks.findIndex((b) => record(b) && b.id === panel.id)
      : -1
  const block = value.blocks[activeIndex]
  const variable = record(block) ? variableFor(block.field) : null
  const options = variable ? composer?.options?.[variable] : undefined
  function change(patch: Partial<EditorValue>) {
    if (readOnly) return
    setReview(null)
    onChange(patch)
  }
  function focusBlock(index: number) {
    const token = root.current?.querySelector<HTMLElement>(
      '[data-editor-index="' + index + '"]'
    )
    if (token) return token.focus()
    root.current?.querySelector<HTMLElement>("[data-composer-body]")?.focus()
    root.current
      ?.querySelector('[data-editor-text="' + index + '"]')
      ?.scrollIntoView?.({ block: "nearest" })
  }
  function close() {
    setPanel(null)
    requestAnimationFrame(() => {
      if (panel === "advanced") advanced.current?.focus()
      else focusBlock(activeIndex)
    })
  }
  function focus(target: string) {
    setPanel(null)
    setTab("write")
    requestAnimationFrame(() => {
      if (target === "name") nameInput.current?.focus()
      else if (target === "language") languageInput.current?.focus()
      else if (/^block:\d+$/.test(target)) focusBlock(Number(target.slice(6)))
      else focusBlock(-1)
      apply.onFocus?.(target)
    })
  }
  const available = languages.find(
    (item) => item.key.toLowerCase() === value.language?.trim().toLowerCase()
  )
  const selectedLanguage = available?.key ?? value.language
  const languageItems = languages.map(({ key, label }) => ({
    value: key,
    label,
  }))
  if (value.language && !available)
    languageItems.unshift({ value: value.language, label: value.language })
  const properties =
    panel === "advanced" ? (
      <PublishingFields
        canApply={canApply}
        readOnly={readOnly}
        settings={value}
        onChange={change}
      />
    ) : activeIndex >= 0 ? (
      <BlockSettings
        variable={variable}
        block={block}
        options={options}
        readOnly={readOnly}
        onChange={(next) => {
          const blocks = value.blocks.slice()
          blocks[activeIndex] = next
          change({ blocks })
        }}
      >
        {renderProperties?.(activeIndex, () => setPanel(null))}
      </BlockSettings>
    ) : null
  const settings = authoring ? (
    <SettingsPanel
      wide={wide}
      title={authoring.title}
      hideDone={authoring.hideDone}
      onClose={authoring.onClose}
    >
      {authoring.body}
    </SettingsPanel>
  ) : properties ? (
    <SettingsPanel
      wide={wide}
      title={panel === "advanced" ? t.advancedTitle : t.properties}
      onClose={close}
    >
      {properties}
    </SettingsPanel>
  ) : null
  const blockIssues: Record<number, string> = {}
  for (const issue of issues) {
    if (/^block:\d+$/.test(issue.target))
      blockIssues[Number(issue.target.slice(6))] = errors(issue.target)
  }

  return (
    <div
      ref={root}
      className="flex min-w-0 flex-col gap-3 min-[1440px]:h-[calc(100dvh-7rem)] min-[1440px]:min-h-[32rem]"
    >
      <header
        inert={!!authoring}
        className="flex min-w-0 flex-wrap items-center gap-2"
      >
        <div className="flex min-w-0 flex-1 basis-full items-center gap-2 md:basis-52">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={t.back}
            onClick={() => {
              if (!unsaved || window.confirm(t.unsaved)) onBack()
            }}
          >
            <ArrowLeft />
          </Button>
          <Input
            ref={nameInput}
            className="min-w-0 flex-1 font-semibold md:text-lg"
            aria-label={t.name}
            aria-invalid={!!nameError}
            aria-describedby={nameError ? issueId + "name" : undefined}
            placeholder={dictionary.telegramTemplates.untitled}
            readOnly={readOnly}
            value={value.name}
            onChange={(e) => change({ name: e.target.value })}
          />
        </div>
        <div className="order-last flex w-full min-w-0 flex-wrap items-center gap-2 text-xs text-muted-foreground md:order-none md:w-auto md:flex-1">
          {saveStatus}
        </div>
        <Select
          items={languageItems}
          value={selectedLanguage}
          disabled={readOnly || !languages.length}
          onValueChange={(language) => {
            if (
              !language ||
              language === selectedLanguage ||
              !languages.some((item) => item.key === language) ||
              readOnly
            )
              return
            setLanguageChanged(
              Boolean(selectedLanguage) || value.blocks.length > 0
            )
            change({ language })
          }}
        >
          <SelectTrigger
            ref={languageInput}
            className="me-auto max-w-44 min-w-0 flex-1 sm:w-40 sm:flex-none md:me-0"
            aria-label={t.language}
            aria-invalid={!!languageError}
            aria-describedby={languageError ? issueId + "language" : undefined}
          >
            <SelectValue placeholder={t.pickLanguage} />
          </SelectTrigger>
          <SelectContent>
            {languageItems.map((item) => (
              <SelectItem
                key={item.value}
                value={item.value}
                disabled={!available && item.value === value.language}
              >
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {(onCopy || onDiscard) && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  aria-label={t.more}
                  variant="outline"
                  size="icon"
                />
              }
            >
              <Ellipsis />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-auto">
              {onCopy && (
                <DropdownMenuItem onClick={onCopy}>
                  {dictionary.telegramDraft.copy}
                </DropdownMenuItem>
              )}
              {onDiscard && !readOnly && (
                <DropdownMenuItem onClick={onDiscard}>
                  {dictionary.telegramDraft.discard}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <TemplateApply
          {...apply}
          saved={apply.saved && !unsaved && !readOnly}
          previewLength={preview.length}
          onCopy={onCopy ?? apply.onCopy}
          onFocus={focus}
          onIssues={(next) => {
            setReview({ key: apply.draftKey, issues: next })
            apply.onIssues?.(next)
          }}
        />
      </header>
      {nameError && (
        <p
          id={issueId + "name"}
          role="alert"
          className="text-sm text-destructive"
        >
          {nameError}
        </p>
      )}
      {languageError && (
        <p
          id={issueId + "language"}
          role="alert"
          className="text-sm text-destructive"
        >
          {languageError}
        </p>
      )}
      {errors("body") && (
        <p role="alert" className="text-sm text-destructive">
          {errors("body")}
        </p>
      )}
      {languageChanged && (
        <p role="status" className="text-sm text-muted-foreground">
          {t.reviewLanguage}
        </p>
      )}
      <div
        inert={!!authoring}
        className="flex flex-wrap items-center justify-between gap-1"
      >
        {scheduleCount > 0 && (
          <p className="text-xs text-muted-foreground">
            {scheduleCount === 1
              ? t.usedOnce
              : formatMessage(t.used, { count: formatNumber(scheduleCount) })}
          </p>
        )}
        <div className="ms-auto flex flex-wrap">
          {onWritingStyle && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onWritingStyle}
              ref={styleTrigger}
            >
              <WandSparkles />
              {t.style}
            </Button>
          )}
          <Button
            ref={advanced}
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setPanel("advanced")}
            aria-expanded={panel === "advanced"}
          >
            <SlidersHorizontal />
            {t.advanced}
          </Button>
        </div>
      </div>
      <Tabs
        value={tab}
        onValueChange={(v) => setTab(String(v))}
        className="min-h-0 flex-1 gap-2"
      >
        {!wide && (
          <TabsList
            variant="line"
            aria-label={t.editor}
            className="w-full border-b"
          >
            <TabsTrigger value="write">{t.write}</TabsTrigger>
            <TabsTrigger value="preview">{t.preview}</TabsTrigger>
          </TabsList>
        )}
        <div className="grid min-h-0 flex-1 gap-5 min-[1440px]:grid-cols-[minmax(0,1.32fr)_minmax(0,1fr)] min-[1440px]:grid-rows-[minmax(0,1fr)]">
          <TabsContent
            value="write"
            keepMounted
            hidden={!wide && tab !== "write"}
            inert={!!authoring || (!wide && tab !== "write")}
            role={wide ? "region" : "tabpanel"}
            aria-label={t.write}
            className="min-h-0 min-w-0"
          >
            <TemplateComposer
              {...composer}
              blocks={value.blocks}
              onChange={(blocks) => change({ blocks })}
              readOnly={readOnly}
              issues={blockIssues}
              activeIndex={
                authoring?.index ?? (activeIndex >= 0 ? activeIndex : undefined)
              }
              onInspect={(index) => {
                const item = value.blocks[index]
                if (record(item) && typeof item.id === "string")
                  setPanel({ id: item.id })
              }}
            />
          </TabsContent>
          <TabsContent
            value="preview"
            keepMounted
            hidden={wide ? !!settings : tab !== "preview"}
            inert={wide ? !!settings : tab !== "preview"}
            role={wide ? "region" : "tabpanel"}
            aria-label={t.preview}
            className="min-h-0 min-w-0"
          >
            <Preview preview={preview} />
          </TabsContent>
          {settings}
        </div>
      </Tabs>
    </div>
  )
}
