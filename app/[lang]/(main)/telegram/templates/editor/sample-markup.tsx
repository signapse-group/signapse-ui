import type { PreviewResponse } from "@/app/lib/telegram/templates"
import { contentKey, indexAi } from "./ai-model"
import type { ReactNode } from "react"
import { record, type Block } from "./composer-value"
import {
  previewSegments,
  type SampleValue,
  type SimulationSample,
} from "./simulate"

type Style = { marks: Set<string>; url?: string }
function positions(blocks: Block[]) {
  const result = new Map<string, Style>()
  function visit(items: Block, parent: Style) {
    if (!Array.isArray(items)) return
    for (const block of items) {
      if (!record(block) || typeof block.id !== "string") continue
      const marks = new Set(parent.marks)
      if (Array.isArray(block.marks))
        for (const mark of block.marks)
          if (typeof mark === "string") marks.add(mark)
      if (typeof block.format === "string") marks.add(block.format)
      const url = typeof block.url === "string" ? block.url : parent.url
      const style = { marks, url }
      result.set(block.id, style)
      if (block.type !== "GROUP") continue
      visit(block.blocks, style)
      if (Array.isArray(block.branches))
        for (const branch of block.branches)
          if (record(branch)) visit(branch.blocks, style)
      visit(block.otherwise, style)
    }
  }
  visit(blocks, { marks: new Set() })
  return result
}

export type Generated = {
  blocks: Block[]
  response: PreviewResponse
  chartRequested: boolean
  style: Block
}

// Only visible positions are published. Remove the submitted list prefix
// before reapplying the current formatting to a shared AI value.
function generatedValues({ blocks, response }: Generated) {
  const index = indexAi(blocks)
  const styles = positions(blocks)
  const values: Record<string, SampleValue> = Object.create(null)
  for (const { id, state, text } of response.segments) {
    const node = index.positions.get(id)
    const key = node && contentKey(node)
    if (!key) continue
    const marks = styles.get(id)?.marks
    const plain = marks?.has("NUMBERED")
      ? text.replace(/^\d+\. /, "")
      : marks?.has("BULLET")
        ? text.replace(/^• /, "")
        : text
    values[key] = { state, text: state === "MISSING" ? null : plain }
  }
  return values
}

export function sampleMarkup(
  blocks: Block[],
  sample: SimulationSample,
  placeholder: string,
  generated?: Generated
) {
  const styles = positions(blocks)
  if (
    generated &&
    JSON.stringify(generated.blocks) === JSON.stringify(blocks)
  ) {
    const { segments, reason } = generated.response
    return {
      runs: segments.map(({ id, text }) => ({
        id,
        text,
        style: styles.get(id) ?? { marks: new Set<string>() },
        pending: false,
      })),
      length: segments.reduce((n, s) => n + s.text.length, 0),
      pending: false,
      reason,
    }
  }
  if (generated) {
    const values = generatedValues(generated)
    sample = {
      ...sample,
      ai: { ...sample.ai, ...values },
      unresolvedAi: new Set(
        [...(sample.unresolvedAi ?? [])].filter(
          (key) => !Object.hasOwn(values, key)
        )
      ),
    }
  }
  const result = previewSegments(blocks, sample, placeholder)
  let number = 0,
    length = 0
  const runs = result.segments.map(({ id, text }) => {
    const style = styles.get(id)!
    number = style.marks.has("NUMBERED") ? number + 1 : 0
    const prefix = number
      ? number + ". "
      : style.marks.has("BULLET")
        ? "• "
        : ""
    length += prefix.length + text.length
    return { id, text: prefix + text, style, pending: result.pending.has(id) }
  })
  return {
    runs,
    length,
    pending: runs.some((run) => run.pending),
    reason: result.reason,
  }
}

type Run = ReturnType<typeof sampleMarkup>["runs"][number]

function safeLink(url: string) {
  return (
    /^https?:\/\/[^/\s]/i.test(url) &&
    !/[\s\\]|%(?![a-f\d]{2})/i.test(url) &&
    URL.canParse(url)
  )
}

// Mirror TemplateMarkup per placement. Never mutate marks in the draft or
// send markup through HTML parsing, even for text read from a stored draft.
function FormattedRun({ run }: { run: Run }) {
  const { marks, url } = run.style
  let text: ReactNode = run.text
  if (run.pending) return <em className="text-muted-foreground">{text}</em>
  if (
    marks.has("MONOSPACE") &&
    url === undefined &&
    !["BOLD", "ITALIC", "UNDERLINE", "STRIKETHROUGH", "QUOTE"].some((mark) =>
      marks.has(mark)
    )
  ) {
    return <code>{text}</code>
  }
  for (const mark of marks) {
    if (mark === "BOLD") text = <strong>{text}</strong>
    if (mark === "ITALIC") text = <em>{text}</em>
    if (mark === "UNDERLINE") text = <u>{text}</u>
    if (mark === "STRIKETHROUGH") text = <s>{text}</s>
  }
  if (url && safeLink(url))
    text = (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-2"
      >
        {text}
      </a>
    )
  return marks.has("QUOTE") ? (
    <blockquote className="border-s-2 ps-2">{text}</blockquote>
  ) : (
    text
  )
}

export function SampleText({
  runs,
  language,
}: {
  runs: Run[]
  language: string
}) {
  return (
    <div lang={language} className="wrap-anywhere whitespace-pre-wrap">
      {runs.map((run, index) => (
        <FormattedRun key={run.id + "-" + index} run={run} />
      ))}
    </div>
  )
}
