"use client"

import { useEffect, useEffectEvent, useState, useRef } from "react"
import { Sparkles } from "lucide-react"
import { usePermissions } from "@/components/permission-provider"
import { Button } from "@/components/ui/button"
import { getPreviewQuota, generatePreview } from "@/app/api/telegram/ai-preview"
import { canPreviewTemplateWithAi } from "@/app/lib/telegram/permissions"
import type {
  PreviewQuota,
  TemplateContent,
} from "@/app/lib/telegram/templates"
import { useLocalization } from "@/app/lib/i18n/provider"
import { reusableAi, type AiNode } from "./ai-model"
import { isVariableId } from "./catalog"
import type { Generated } from "./sample-markup"
import type { SampleSelection } from "./sample-preview"
import { record, type Block } from "./composer-value"

function signature(node: AiNode) {
  return JSON.stringify([
    node.instruction,
    node.sources,
    node.references,
    node.field,
  ])
}

function Stale({
  generated,
  blocks,
  style,
}: {
  generated: Generated
  blocks: Block[]
  style: Block
}) {
  const {
    dictionary: { telegramPreview: t, telegramCatalog: labels },
  } = useLocalization()
  const before = reusableAi(generated.blocks)
  const stale = []
  for (const [key, node] of reusableAi(blocks)) {
    const previous = before.get(key)
    if (!previous) continue
    if (style !== generated.style) return <p role="status">{t.staleAll}</p>
    if (signature(node) !== signature(previous)) {
      stale.push(
        typeof node.name === "string" && node.name.trim()
          ? node.name
          : typeof node.field === "string" && isVariableId(node.field)
            ? labels.names[node.field]
            : labels.ai
      )
    }
  }
  return stale.length ? (
    <p role="status">
      {t.stale} · {stale.join(", ")}
    </p>
  ) : null
}

type Session = { context: string; generated?: Generated; notice?: string }

export function useAiPreview(
  accountId: number,
  content: TemplateContent,
  blocks: Block[],
  selection: SampleSelection,
  onDenied: (code: string) => void
) {
  const allowed = canPreviewTemplateWithAi(usePermissions())
  const {
    dictionary: { telegramPreview: t, common },
    formatMessage,
    formatDateTime,
  } = useLocalization()
  const context = JSON.stringify([
    accountId,
    allowed,
    content.language,
    selection.asset,
    selection.scenario,
  ])
  const [session, setSession] = useState<Session>({ context })
  const [quota, setQuota] = useState<PreviewQuota | null>()
  const [pending, setPending] = useState(false)
  const [denied, setDenied] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const busy = useRef(false)
  const style = content.configuration?.style ?? ""
  // Changing away and back must not revive an earlier result or pending article.
  if (session.context !== context) setSession({ context })
  const { generated, notice } = session
  function retry() {
    setQuota(undefined)
    setAttempt((n) => n + 1)
  }
  function reject(code: string) {
    if (["ACCOUNT_CHANGED", "UNAUTHORIZED", "FORBIDDEN"].includes(code)) {
      onDenied(code)
      return true
    }
    if (code === "ACTION_FORBIDDEN") {
      setDenied(true)
      setSession({ context })
      return true
    }
    return false
  }
  const rejectQuota = useEffectEvent(reject)
  useEffect(() => {
    if (!allowed) return
    let active = true
    async function load() {
      const result = await getPreviewQuota(accountId).catch(() => null)
      if (!active) return
      if (result && "data" in result) setQuota(result.data)
      else if (!result || !rejectQuota(result.errorCode)) setQuota(null)
    }
    void load()
    return () => {
      active = false
    }
  }, [accountId, allowed, attempt])
  useEffect(() => {
    if (!quota || pending || denied || !allowed) return
    const delay = Date.parse(quota.resetAt) - Date.now()
    if (delay <= 0 || delay > 2147483500) return
    const timer = setTimeout(retry, delay + 100)
    return () => clearTimeout(timer)
  }, [quota, pending, denied, allowed])

  async function generate() {
    if (busy.current || !quota?.remaining || !allowed || denied) return
    const publication = content.configuration?.publication
    const chartRequested =
      !record(publication) || publication.includeChart !== false
    busy.current = true
    setPending(true)
    try {
      const result = await generatePreview(accountId, {
        ...selection,
        content,
        requestId: crypto.randomUUID(),
      })
      if ("errorCode" in result) {
        if (reject(result.errorCode)) return
        const message =
          result.errorCode === "PREVIEW_DUPLICATE"
            ? t.duplicate
            : result.errorCode === "INVALID_INPUT"
              ? t.INVALID_DOCUMENT
              : t.failure
        setSession((current) =>
          current === session ? { ...current, notice: message } : current
        )
        retry()
        return
      }
      const response = result.data
      setQuota(response.quota)
      if (Date.parse(response.quota.resetAt) <= Date.now()) retry()
      if (response.decision === "FAILED") {
        const reason = response.reason
        setSession((current) =>
          current === session
            ? {
                ...current,
                notice:
                  reason === "MARKET_CONTENT" ||
                  reason === "NO_VISIBLE_MARKET_CONTENT" ||
                  reason === "QUOTA_EXHAUSTED"
                    ? undefined
                    : t[reason],
              }
            : current
        )
      } else
        setSession((current) =>
          current === session
            ? {
                context,
                generated: { blocks, response, style, chartRequested },
              }
            : current
        )
    } catch {
      setSession((current) =>
        current === session ? { ...current, notice: t.failure } : current
      )
      retry()
    } finally {
      busy.current = false
      setPending(false)
    }
  }
  if (!allowed) return {}
  if (denied) return { footer: <p role="alert">{t.forbidden}</p> }
  return {
    generated,
    footer: (
      <div className="grid w-full min-w-0 gap-2 text-xs wrap-anywhere">
        {generated && (
          <Stale generated={generated} blocks={blocks} style={style} />
        )}
        {generated?.response.decision === "SKIP" && (
          <p role="status">
            {generated.response.charged ? t.charged : t.free}{" "}
            {formatMessage(t.usage, {
              used: quota?.used ?? generated.response.quota.used,
            })}
          </p>
        )}
        {notice && <p role="alert">{notice}</p>}
        {quota?.remaining === 0 && <p role="status">{t.QUOTA_EXHAUSTED}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={generate}
            disabled={
              pending ||
              !quota?.remaining ||
              !content.language ||
              !content.configuration
            }
          >
            <Sparkles aria-hidden />
            {pending ? t.generating : generated ? t.regenerate : t.generate}
          </Button>
          <span role="status" className="text-muted-foreground">
            {quota
              ? formatMessage(t.quota, {
                  remaining: quota.remaining,
                  limit: quota.limit,
                  time: formatDateTime(quota.resetAt, {
                    hour: "numeric",
                    minute: "2-digit",
                  }),
                })
              : quota === null
                ? t.unavailable
                : common.loading}
          </span>
          {quota !== undefined && !quota?.remaining && (
            <Button type="button" variant="ghost" size="sm" onClick={retry}>
              {common.retry}
            </Button>
          )}
        </div>
      </div>
    ),
  }
}
