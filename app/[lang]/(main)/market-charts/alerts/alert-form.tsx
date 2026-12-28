"use client"
import { useEffect, useRef } from "react"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Spinner } from "@/components/ui/spinner"
import { ArrowLeft, Bell, Trash2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { LocalizedLink } from "@/components/localized-link"
import { usePriceRoute } from "../../telegram/use-price-route"
import type { PriceScope } from "../../telegram/price-alert-action"
import type { AppLocale } from "@/app/lib/i18n/config"
import { formatDateTime, formatNumber } from "@/app/lib/i18n/format"
import { AlertSelect } from "./alert-select"
import {
  Conditions,
  ConditionPreview,
  validRule,
  conditionName,
  isAdvanced,
  type PickTarget,
  type Preview,
} from "./conditions"
import { AlertUsage, type AlertRow } from "./manager"
import type { Usage } from "./manager/model"
import { alertCopy } from "./copy"
import { Expiration, expiryAt, type Expiry } from "./expiry"

export interface AlertDraft extends AlertRow {
  mode: "edit" | "create"
  version?: number
  automatic: boolean
  expiry: Expiry
}
export type FormState = "ready" | "conflict" | "pending" | "error" | "duplicate"
type Props = {
  lang: AppLocale
  draft: AlertDraft
  price?: number
  precision?: number
  now: number
  usage: Usage
  preview?: Preview
  state: FormState
  route: {
    enabled: boolean
    destination: string | null
    href?: string
    scope?: PriceScope
  }
  advancedEnabled: boolean
  onChange: (draft: AlertDraft) => void
  live?: {
    message?: string
    field?: string
    checking?: boolean
    onFollowLive?: () => void
    check?: () => void
    onBack: () => void
  }
  onPick?: (target: PickTarget) => void
  onCancel: () => void
  onDelete: () => void
  onReload: () => void
  onExisting: () => void
  onCreate: (draft: AlertDraft) => void
  onSave: (draft: AlertDraft) => void
}
export function canSubmit(
  d: AlertDraft,
  state: FormState,
  now: number,
  preview?: Preview
) {
  return (
    validRule(d.rule, preview) &&
    !!d.name.trim() &&
    expiryAt(d.expiry, now) !== null &&
    state !== "conflict" &&
    state !== "pending"
  )
}

export function AlertForm({
  lang,
  draft: d,
  price,
  precision,
  now,
  usage,
  preview,
  state,
  route: initialRoute,
  advancedEnabled,
  live,
  onChange,
  onPick,
  onCancel,
  onDelete,
  onReload,
  onExisting,
  onCreate,
  onSave,
}: Props) {
  const t = alertCopy(lang)
  const { result, reload } = usePriceRoute(initialRoute.scope)
  const route =
    result?.kind === "ready"
      ? {
          enabled: result.setting.enabled,
          destination:
            result.targets.find(
              (target) => target.id === result.setting.destination?.id
            )?.displayLabel ?? null,
          href: "/telegram#price-alerts",
        }
      : initialRoute
  const form = useRef<HTMLFormElement>(null)
  const invalidName = !d.name.trim() || live?.field === "name"
  useEffect(() => {
    if (!live?.field || state === "pending") return
    const invalid = form.current?.querySelector<HTMLElement>(
      '[aria-invalid="true"]'
    )
    const target =
      invalid ?? form.current?.querySelector<HTMLElement>("[data-alert-error]")
    target?.focus()
  }, [live?.field, state])
  const edit = d.mode === "edit",
    every = d.frequency === "every",
    advanced = isAdvanced(d.rule)
  const blocked =
    !!live?.checking ||
    !!live?.check ||
    !!live?.field ||
    !canSubmit(d, state, now, preview)
  function update(patch: Partial<AlertDraft>) {
    const next = { ...d, ...patch }
    if (next.automatic) next.name = conditionName(next.rule, next.asset, lang)
    onChange(next)
  }
  const conditionProps = { lang, value: d.rule, preview, asset: d.asset }
  return (
    <form
      ref={form}
      className="flex min-h-0 flex-1 flex-col text-xs"
      onSubmit={(e) => {
        e.preventDefault()
        if (!blocked) (edit ? onSave : onCreate)(d)
      }}
    >
      <div
        inert={state === "pending" || !!live?.check}
        className="flex min-h-0 flex-1 flex-col"
      >
        <header className="flex min-h-10 shrink-0 items-center gap-1.5 border-b px-3">
          {edit ? (
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={t("back")}
              onClick={onCancel}
            >
              <ArrowLeft />
            </Button>
          ) : (
            <Bell className="size-4" />
          )}
          <h2 className="mr-auto text-sm font-semibold">
            {t(edit ? "edit" : "create")}
          </h2>
          {edit && (
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={t("delete")}
              title={t("delete")}
              disabled={state === "conflict"}
              onClick={onDelete}
            >
              <Trash2 />
            </Button>
          )}
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={t("close")}
            onClick={onCancel}
          >
            <X />
          </Button>
        </header>
        <ScrollArea
          className="min-h-0 flex-1"
          viewportProps={{ className: "overscroll-contain" }}
        >
          {advanced && (
            <div className="sticky top-0 z-10 bg-card [@media(max-height:560px)]:static">
              <ConditionPreview
                checking={live?.checking}
                onFollowLive={live?.onFollowLive}
                {...conditionProps}
                currentPrice={price}
              />
            </div>
          )}
          <div className="space-y-2.5 px-3 py-2 text-xs">
            {!advanced && (
              <div className="flex justify-between gap-2">
                <div>
                  <strong className="text-sm">{d.asset}</strong>
                </div>
                <span className="text-sm text-(color:--badge-success-fg)">
                  {price === undefined
                    ? t("missing")
                    : formatNumber(price, lang, {
                        minimumFractionDigits: precision ?? 2,
                        maximumFractionDigits: precision ?? 8,
                      })}
                </span>
              </div>
            )}
            <Field data-invalid={invalidName}>
              <div className="flex items-center justify-between gap-2">
                <FieldLabel
                  htmlFor="alert-name"
                  className="flex-1 text-xs font-medium"
                >
                  {t("name")}
                  {d.automatic && (
                    <Badge variant="info" className="ml-auto">
                      {t("auto")}
                    </Badge>
                  )}
                </FieldLabel>
                {!d.automatic && (
                  <Badge
                    render={<button type="button" />}
                    variant="link"
                    className="cursor-pointer text-(color:--badge-info-fg)"
                    onClick={() => update({ automatic: true })}
                  >
                    {t("reset")}
                  </Badge>
                )}
              </div>
              <Input
                id="alert-name"
                aria-label={t("name")}
                value={d.name}
                placeholder={conditionName(d.rule, d.asset, lang)}
                aria-invalid={invalidName}
                aria-describedby={invalidName ? "alert-name-error" : undefined}
                onChange={(e) =>
                  update({ name: e.target.value, automatic: false })
                }
              />
              {invalidName && (
                <p
                  id="alert-name-error"
                  role="alert"
                  className="text-destructive"
                >
                  {t(!d.name.trim() ? "required" : "invalidField")}
                </p>
              )}
            </Field>
            <Conditions
              {...conditionProps}
              onChange={(rule) => update({ rule })}
              serverField={live?.field}
              onPick={onPick}
              advancedEnabled={advancedEnabled}
            />
            <fieldset className="space-y-2">
              <legend className="mb-1.5 font-medium">{t("frequency")}</legend>
              <div className="grid grid-cols-2 rounded-lg border bg-background p-0.5">
                {(["once", "every"] as const).map((f) => (
                  <Button
                    key={f}
                    size="sm"
                    variant={d.frequency === f ? "secondary" : "ghost"}
                    className="h-auto min-h-7 text-xs whitespace-normal"
                    aria-pressed={d.frequency === f}
                    aria-invalid={
                      live?.field === "frequency" && d.frequency === f
                    }
                    onClick={() => update({ frequency: f })}
                  >
                    {t(f)}
                  </Button>
                ))}
              </div>
              {live?.field === "frequency" && (
                <p role="alert" className="text-destructive">
                  {t("invalidField")}
                </p>
              )}
              {every && !edit && !d.rule.event && (
                <p className="text-muted-foreground">{t("schedule")}</p>
              )}
            </fieldset>
            <div
              className={
                every && d.expiry.preset !== "custom"
                  ? "grid grid-cols-2 gap-2"
                  : "space-y-2"
              }
            >
              {every && (
                <div className="space-y-1.5">
                  <div className="font-medium">{t("cooldown")}</div>
                  <AlertSelect
                    label={t("cooldown")}
                    value={d.cooldown}
                    invalid={live?.field === "cooldownMinutes"}
                    options={["off", "1m", "5m", "15m", "1h"].map((value) => ({
                      value,
                      label: value === "off" ? t("off") : value,
                    }))}
                    onChange={(v) =>
                      update({ cooldown: v as AlertRow["cooldown"] })
                    }
                  />
                  {live?.field === "cooldownMinutes" && (
                    <p role="alert" className="text-destructive">
                      {t("invalidField")}
                    </p>
                  )}
                </div>
              )}
              <Expiration
                lang={lang}
                value={d.expiry}
                now={now}
                onChange={(expiry) => update({ expiry })}
              />
            </div>
            {edit && (every || d.cooldownUntil) && (
              <p className="rounded border-l-2 bg-(--badge-info-bg) p-2 text-(color:--badge-info-fg)">
                {d.cooldownUntil
                  ? [
                      t("until"),
                      live
                        ? formatDateTime(d.cooldownUntil, lang, {
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                            timeZoneName: "shortOffset",
                          })
                        : d.cooldownUntil,
                      live || d.status === "paused" ? t("paused") : "",
                      t("resetTimer"),
                    ].join(" ")
                  : t("resetTimer")}
              </p>
            )}
            {d.expiry.preset === "never" && (
              <p className="text-muted-foreground">{t("forever")}</p>
            )}
            <section className="space-y-2 border-t pt-4">
              <h3 className="font-medium">{t("channels")}</h3>
              <div className="flex flex-wrap gap-4">
                <label className="flex min-h-6 items-center gap-2">
                  <Checkbox checked disabled />
                  {t("app")}
                </label>
                <label className="flex min-h-6 items-center gap-2">
                  <Checkbox
                    checked={d.telegram}
                    disabled={!route.destination}
                    onCheckedChange={(telegram) => update({ telegram })}
                  />
                  Telegram
                </label>
              </div>
              {initialRoute.scope && result?.kind !== "ready" ? (
                result ? (
                  <p role="alert">
                    {t("routeError")}{" "}
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      onClick={() => void reload()}
                    >
                      {t("routeRetry")}
                    </Button>
                  </p>
                ) : (
                  <p role="status">{t("routeLoading")}</p>
                )
              ) : (
                <div className="flex flex-wrap justify-between gap-1 rounded bg-muted p-2">
                  <span>{t("destination")}</span>
                  {route.destination ? (
                    <span>
                      {route.destination}
                      {!route.enabled && " · " + t("routeOff")}
                    </span>
                  ) : (
                    <LocalizedLink
                      href={route.href ?? "/telegram"}
                      target="_blank"
                      className="underline"
                    >
                      {t("configure")}
                    </LocalizedLink>
                  )}
                </div>
              )}
              {edit && (
                <p className="text-muted-foreground">
                  {t(d.telegram ? "retry" : "noTelegram")}
                </p>
              )}
            </section>
          </div>
        </ScrollArea>
      </div>
      <footer className="max-h-[45%] shrink-0 overflow-y-auto border-t bg-card px-3 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]">
        <div className="space-y-1 pb-1.5 empty:hidden">
          {!edit && (
            <AlertUsage
              usage={usage}
              lang={lang}
              onManage={() => {
                if (!blocked) onCreate(d)
              }}
              disabled={blocked}
            />
          )}
          {live?.message && (
            <p
              data-alert-error
              tabIndex={-1}
              role="alert"
              className="text-destructive"
            >
              {live.message}
            </p>
          )}
          {live?.check && (
            <Button
              type="button"
              disabled={state === "pending"}
              variant="outline"
              onClick={live.check}
            >
              {t("reconcile")}
            </Button>
          )}
          {state === "error" && (
            <p role="alert" className="text-destructive">
              {t("error")}
            </p>
          )}
          {(state === "conflict" || state === "duplicate") && (
            <div
              role="alert"
              className="space-y-2 rounded-lg border bg-(--badge-warning-bg)/40 p-3 text-(color:--badge-warning-fg)"
            >
              <strong>{t(state)}</strong>
              {state === "conflict" && <p>{t("discard")}</p>}
              <div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={state === "conflict" ? onReload : onExisting}
                >
                  {t(state === "conflict" ? "reload" : "existing")}
                </Button>
              </div>
            </div>
          )}
        </div>
        <div className="sticky bottom-0 grid grid-cols-2 gap-2 bg-card">
          <Button
            disabled={state === "pending"}
            variant="secondary"
            onClick={state === "duplicate" && live ? live.onBack : onCancel}
          >
            {t(state === "duplicate" && live ? "back" : "cancel")}
          </Button>
          <Button
            type="submit"
            disabled={blocked}
            className="h-auto min-h-8 whitespace-normal"
          >
            {state === "pending" && <Spinner aria-hidden="true" />}
            {t(
              state === "pending"
                ? "pending"
                : edit
                  ? state === "duplicate"
                    ? "saveAnyway"
                    : "save"
                  : state === "duplicate"
                    ? "continue"
                    : "create"
            )}
          </Button>
        </div>
      </footer>
    </form>
  )
}
