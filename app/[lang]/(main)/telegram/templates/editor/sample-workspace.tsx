"use client"

import {
  useEffect,
  useEffectEvent,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react"
import { getStarters, getTemplateSamples } from "@/app/api/telegram/templates"
import { useAiPreview } from "./ai-preview"
import type {
  TemplateContent,
  Starter,
  TemplateSample,
} from "@/app/lib/telegram/templates"
import { TemplateAuthoring } from "./template-authoring"
import { Preview, type EditorValue } from "./template-editor"
import { defaultSampleSelection } from "./sample-preview"
import { useSampleMessage } from "./sample-message"
import { legacySources } from "./ai-model"
import { record, type Block } from "./composer-value"

type Source = {
  accountId: number
  content: TemplateContent
  value: EditorValue
  onDenied: (code: string) => void
}
type Catalog = { samples: TemplateSample[]; starters: Starter[] }
function needsOriginal(blocks: Block[]): boolean {
  return blocks.some(
    (block) =>
      record(block) &&
      ((block.type === "AI" && !!legacySources(block)) ||
        ["blocks", "branches", "otherwise"].some(
          (key) => Array.isArray(block[key]) && needsOriginal(block[key])
        ))
  )
}

// The workspace is keyed by account and template. Fetch the complete sample
// matrix once, independently of keystrokes, asset and scenario changes.
function useWorkspacePreview({ accountId, content, value, onDenied }: Source) {
  const [selection, onSelect] = useState(defaultSampleSelection)
  const [attempt, retry] = useState(0)
  const [catalog, setCatalog] = useState<Catalog | null>()
  const [legacy] = useState(() => needsOriginal(value.blocks))
  const deny = useEffectEvent(onDenied)
  useEffect(() => {
    let closed = false
    async function load() {
      try {
        const response = await getTemplateSamples(accountId)
        if (closed) return
        if ("errorCode" in response) {
          if (
            ["ACCOUNT_CHANGED", "FORBIDDEN", "UNAUTHORIZED"].includes(
              response.errorCode
            )
          )
            return deny(response.errorCode)
          setCatalog(null)
          return
        }
        const starters: Starter[] = []
        if (legacy) {
          const originals = await Promise.all([
            getStarters(accountId, "EN"),
            getStarters(accountId, "VI"),
          ])
          if (closed) return
          for (const original of originals) {
            if ("data" in original) starters.push(...original.data)
            else if (
              ["ACCOUNT_CHANGED", "FORBIDDEN", "UNAUTHORIZED"].includes(
                original.errorCode
              )
            )
              return deny(original.errorCode)
          }
        }
        setCatalog({ samples: response.data, starters })
      } catch {
        if (!closed) setCatalog(null)
      }
    }
    void load()
    return () => {
      closed = true
    }
  }, [accountId, legacy, attempt])
  const ai = useAiPreview(accountId, content, value.blocks, selection, onDenied)
  return useSampleMessage({
    ...ai,
    selection,
    onSelect,
    language: value.language,
    blocks: value.blocks,
    includeChart: value.includeChart,
    samples: catalog?.samples ?? [],
    starters: catalog?.starters,
    loading: catalog === undefined,
    error: catalog === null,
    onRetry: () => {
      setCatalog(undefined)
      retry((n) => n + 1)
    },
  })
}

export function SampleAuthoring({
  content,
  accountId,
  onDenied,
  fixedNotice,
  ...props
}: Source &
  Omit<ComponentProps<typeof TemplateAuthoring>, "preview"> & {
    fixedNotice?: ReactNode
  }) {
  const preview = useWorkspacePreview({
    content,
    accountId,
    onDenied,
    value: props.value,
  })
  return (
    <TemplateAuthoring
      {...props}
      preview={
        fixedNotice
          ? {
              ...preview,
              footer: (
                <>
                  {fixedNotice}
                  {preview.footer}
                </>
              ),
            }
          : preview
      }
    />
  )
}
export function LibraryPreview(props: Source) {
  const preview = useWorkspacePreview(props)
  return (
    <div className="mx-auto w-full max-w-xl min-w-0">
      <Preview preview={preview} />
    </div>
  )
}
