import type { TemplateContent } from "@/app/lib/telegram/templates"
import type { EditorValue } from "./template-editor"
import { record, type Block } from "./composer-value"

export function editorValue(content: TemplateContent): EditorValue {
  const config = content.configuration
  const publication = record(config?.publication) ? config.publication : {}
  return {
    name: content.name ?? "",
    language: content.language,
    blocks: Array.isArray(config?.blocks) ? config.blocks : [],
    includeChart: publication.includeChart !== false,
    linkPrevious: publication.linkPrevious !== false,
  }
}

// PUT replaces all fields. Only patch the specific keys changed by a control.
// In particular a language change must not reserialize the body or AI blocks.
export function editContent(
  content: TemplateContent,
  patch: Partial<EditorValue>
): TemplateContent {
  const result = { ...content }
  if (patch.name !== undefined) result.name = patch.name || null
  if (patch.language !== undefined) result.language = patch.language
  if (
    patch.blocks !== undefined ||
    patch.includeChart !== undefined ||
    patch.linkPrevious !== undefined
  ) {
    const config = { ...content.configuration }
    if (patch.blocks !== undefined) config.blocks = patch.blocks
    if (patch.includeChart !== undefined || patch.linkPrevious !== undefined) {
      const publication = record(config.publication)
        ? { ...config.publication }
        : {}
      if (patch.includeChart !== undefined)
        publication.includeChart = patch.includeChart
      if (patch.linkPrevious !== undefined)
        publication.linkPrevious = patch.linkPrevious
      config.publication = publication
    }
    result.configuration = config
  }
  return result
}

// This lower bound excludes conditional text, fallback text and dynamic values.
// The producer checks all publishing branches during validation.
export function fixedLength(blocks: Block[]): number {
  let length = 0
  for (const block of blocks) {
    if (!record(block) || block.condition != null || block.onMissing != null)
      continue
    if (block.type === "TEXT" && typeof block.text === "string")
      length += block.text.length
    if (
      block.type === "GROUP" &&
      !block.branches &&
      !block.otherwise &&
      Array.isArray(block.blocks)
    )
      length += fixedLength(block.blocks)
  }
  return length
}
