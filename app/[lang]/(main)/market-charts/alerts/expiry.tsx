import type { AppLocale } from "@/app/lib/i18n/config"
import { useBrowserTimeZone } from "@/app/lib/i18n/browser-time-zone"
import { formatDateTime } from "@/app/lib/i18n/format"
import { Input } from "@/components/ui/input"
import { AlertSelect } from "./alert-select"
import { alertCopy } from "./copy"
import type { ExpirationInput } from "./contract"

export type Expiry = {
  preset: "never" | "hour" | "day" | "week" | "custom"
  local: string
  original?: string
}
export function expiryRequest({ preset, local }: Expiry): ExpirationInput {
  if (preset === "custom")
    return { expiration: "CUSTOM", expiresAt: new Date(local).toISOString() }
  return {
    expiration: (
      {
        never: "NEVER",
        hour: "ONE_HOUR",
        day: "ONE_DAY",
        week: "SEVEN_DAYS",
      } as const
    )[preset],
  }
}
export function localInput(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16)
}
export function expiryAt({ preset, local, original }: Expiry, now: number) {
  if (original) return Date.parse(original) > now ? original : null
  if (preset === "never") return undefined
  const value =
    preset === "custom"
      ? new Date(local)
      : new Date(now + { hour: 1, day: 24, week: 168 }[preset] * 3600000)
  if (
    !Number.isFinite(value.getTime()) ||
    value.getTime() <= now ||
    (preset === "custom" && localInput(value) !== local)
  )
    return null
  return value.toISOString()
}
export function Expiration({
  value,
  onChange,
  lang,
  renew = false,
  now,
}: {
  value: Expiry
  onChange: (value: Expiry) => void
  lang: AppLocale
  renew?: boolean
  now: number
}) {
  const t = alertCopy(lang),
    zone = useBrowserTimeZone()
  const presets = ["never", "hour", "day", "week", "custom"] as const
  const date = expiryAt(value, now)
  const label = t(renew ? "newExpiry" : "expires")
  return (
    <div className="min-w-0 space-y-1.5">
      <div className="font-medium">{label}</div>
      <AlertSelect
        label={label}
        options={presets
          .filter((p) => !renew || p !== "never")
          .map((p) => ({ label: t(p), value: p }))}
        value={value.preset}
        onChange={(p) =>
          onChange({ local: value.local, preset: p as Expiry["preset"] })
        }
      />
      {value.preset === "custom" && (
        <label className="block space-y-1 text-muted-foreground">
          {t("local")} · {zone}
          <Input
            className="min-w-0 text-foreground md:text-xs"
            type="datetime-local"
            aria-invalid={date === null}
            value={value.local}
            onChange={(e) =>
              onChange({ preset: "custom", local: e.target.value })
            }
          />
        </label>
      )}
      {renew && (
        <p className="text-xs text-muted-foreground">
          {t("now")} ·{" "}
          {formatDateTime(now, lang, {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: zone,
          })}{" "}
          · {zone}
        </p>
      )}
      {date === null ? (
        <p role="alert" className="text-destructive">
          {t("invalid")}
        </p>
      ) : date ? (
        <p className="text-(color:--badge-info-fg)">
          {t("expires")}{" "}
          {formatDateTime(date, lang, {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: zone,
          })}{" "}
          · {zone}
        </p>
      ) : null}
    </div>
  )
}
