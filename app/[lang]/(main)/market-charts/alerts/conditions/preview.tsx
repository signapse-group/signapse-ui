import { Fragment } from "react"
import { Button } from "@/components/ui/button"
import type { AppLocale } from "@/app/lib/i18n/config"
import { copy } from "./copy"
import {
  type Rule,
  type Leaf,
  type Preview,
  isAdvanced,
  leaves,
  priceText,
  conditionType,
} from "./model"
import { cn } from "@/lib/utils"

export type ConditionProps = {
  value: Rule
  preview?: Preview
  lang: AppLocale
  asset: string
  source?: string
  currentPrice?: number
  checking?: boolean
  onFollowLive?: () => void
}

const previewCopy = {
  en: {
    follow: "Follow live",
    pending: "Checking the event for up to 1 s.",
    waiting: "You can still save.",
    baseline: "Baseline set. Waiting for a new match.",
    skipped: "Watching for the next event.",
    count: "conditions matched",
  },
  vi: {
    follow: "Theo dõi trực tiếp",
    pending: "Kiểm tra sự kiện trong tối đa 1 giây.",
    waiting: "Bạn vẫn có thể lưu.",
    baseline: "Đã đặt mốc. Đang chờ lần khớp mới.",
    skipped: "Đang theo dõi sự kiện tiếp theo.",
    count: "điều kiện khớp",
  },
}

function jumpToCondition(button: HTMLButtonElement, id: string) {
  const row = Array.from(
    button.form?.querySelectorAll<HTMLElement>("[data-condition-id]") ?? []
  ).find((node) => node.dataset.conditionId === id)
  const control = row?.querySelector<HTMLElement>('[role="combobox"]')
  if (!control) return
  control.focus({ preventScroll: true })
  const viewport = control.closest<HTMLElement>(
    '[data-slot="scroll-area-viewport"]'
  )
  const header = button.closest("section")
  if (
    viewport &&
    header?.parentElement &&
    getComputedStyle(header.parentElement).position === "sticky"
  ) {
    viewport.scrollTop +=
      control.getBoundingClientRect().top -
      header.getBoundingClientRect().bottom -
      40
  } else control.scrollIntoView?.({ block: "center" })
}

function Expression({
  value,
  preview,
  lang,
}: {
  value: Rule
  preview?: Preview
  lang: AppLocale
}) {
  const items = leaves(value)
  const t = copy[lang]
  function leaf(item: Leaf) {
    const name = "C" + (items.indexOf(item) + 1)
    const result = preview?.rows[item.id]?.result
    const detail =
      result === undefined
        ? t.unavailable
        : result === null
          ? t.unknown
          : result
            ? t.yes
            : t.no
    return (
      <>
        {item.not && "NOT "}
        <Button
          type="button"
          size="xs"
          variant="outline"
          className="min-w-6 px-1"
          aria-label={name + " · " + t[item.operator] + " · " + detail}
          onClick={(e) => jumpToCondition(e.currentTarget, item.id)}
        >
          {name}
        </Button>
      </>
    )
  }
  const group = (
    current: Pick<Rule, "logic" | "not" | "children">,
    nested: boolean
  ): React.ReactNode => {
    const wrap =
      nested ||
      current.not ||
      (!!value.event && current.logic === "OR" && current.children.length > 1)
    return (
      <>
        {current.not && "NOT "}
        {wrap && "("}
        {current.children.map((item, index) => (
          <Fragment key={item.id}>
            {index > 0 && " " + current.logic + " "}
            {"children" in item ? group(item, true) : leaf(item)}
          </Fragment>
        ))}
        {wrap && ")"}
      </>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
      {value.event && <>{leaf(value.event)} AND </>}
      {group(value, false)}
    </div>
  )
}

export function ConditionPreview({
  value,
  preview,
  lang,
  asset,
  currentPrice,
  checking,
  onFollowLive,
}: ConditionProps) {
  if (!isAdvanced(value)) return null
  const t = copy[lang]
  const p = previewCopy[lang]
  const items = leaves(value)
  const signal = items.some((x) =>
    ["calendar", "marketEvent"].includes(conditionType(x.operator))
  )
  const rows = items.map((x) => preview?.rows[x.id])
  const status = preview?.status
  const price = preview ? preview.price : signal ? undefined : currentPrice
  function statusText() {
    if (checking)
      return lang === "vi" ? "Đang kiểm tra điều kiện…" : "Checking conditions…"
    if (
      preview?.issue === "contradictory" ||
      (preview?.issue === "always" && !value.event)
    )
      return lang === "vi"
        ? "Kiểm tra lại cấu hình điều kiện."
        : "Check the condition settings."
    if (!status) return t.notReady
    if (status === "skipped") return t.skipped + " " + p.skipped
    if (status === "pending") return t.waiting + " · " + p.pending
    if (
      status === "waiting" &&
      preview?.reason === "MISSING_DATA" &&
      !preview.issue
    )
      return t.waiting + " · " + p.waiting
    if (preview?.reason === "BASELINE") return p.baseline
    return status === "conditions" ? t.conditionsPending : t[status]
  }
  return (
    <section
      aria-label={t.preview}
      className="grid shrink-0 gap-1.5 border-b bg-gradient-to-r from-[var(--badge-success-bg)]/30 to-muted/30 px-4 py-3.5 text-xs [overflow-wrap:anywhere]"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-1">
        <strong className="text-xs font-medium">
          <span className="mr-1 inline-block size-1.5 rounded-full bg-[var(--badge-success-fg)]" />
          {t.preview}
        </strong>
        <span className="text-muted-foreground">
          {preview?.eventTime && t.eventLabel + " · "}
          {preview?.time}
        </span>
      </div>
      <div className="flex flex-wrap justify-between gap-x-1">
        <span>
          {asset}
          {price !== undefined && " · " + priceText(price, lang)}
        </span>
        <span className="font-medium">
          {preview
            ? (preview.matched ?? rows.filter((x) => x?.result).length)
            : "—"}
          /{rows.length} {signal && rows.length > 1 ? p.count : t.matched}
        </span>
      </div>
      <div aria-hidden className="flex gap-1">
        {rows.map((x, i) => (
          <span
            key={i}
            className={cn(
              "h-[3px] flex-1 rounded-sm",
              x?.result === true
                ? "bg-[var(--badge-success-fg)]"
                : x?.result === null
                  ? "bg-[var(--badge-info-fg)]"
                  : "bg-muted-foreground/40"
            )}
          />
        ))}
      </div>
      {rows.length > 1 && (
        <Expression value={value} preview={preview} lang={lang} />
      )}
      <p
        role="status"
        className={cn(
          status === "trigger" || (status === "next" && preview?.outcome)
            ? "text-[var(--badge-success-fg)]"
            : status === "waiting" ||
                status === "pending" ||
                status === "skipped"
              ? "text-[var(--badge-info-fg)]"
              : ""
        )}
      >
        {preview?.outcome !== undefined && (
          <span>
            {t.outcome} ·{" "}
            {preview.outcome === null
              ? t.unknown
              : preview.outcome
                ? t.true
                : t.false}{" "}
            ·{" "}
          </span>
        )}
        {statusText()}
      </p>
      {preview?.eventTime && status !== "pending" && onFollowLive && (
        <Button
          variant="outline"
          size="xs"
          type="button"
          className="justify-self-start"
          onClick={onFollowLive}
        >
          {p.follow}
        </Button>
      )}
      {preview?.latest && (
        <p className="text-muted-foreground">
          {t.current} · {preview.latest.time}
          {preview.latest.price !== undefined &&
            " · " + priceText(preview.latest.price, lang)}
        </p>
      )}
    </section>
  )
}
