import { useId, useState } from "react"
import { Check, CircleAlert, Minus, Plus } from "lucide-react"
import type { AppLocale } from "@/app/lib/i18n/config"
import { Button } from "@/components/ui/button"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { Input } from "@/components/ui/input"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { AlertSelect } from "../alert-select"
import { copy } from "./copy"
import { conditionType, type Leaf } from "./model"
import { signalFieldCopy } from "./signal-field-copy"
import {
  currencyCodes,
  impacts,
  scopes,
  signalErrors,
  signalOperators,
  usesDuration,
} from "./signals"

type Props = {
  item: Leaf
  lang: AppLocale
  simple: boolean
  onChange: (next: Leaf) => void
  serverField?: string
}
const presets = [1, 5, 10, 15, 30, 60, 120, 240, 480, 720, 1440]
const commonCodes =
  "USD EUR GBP JPY CHF CAD AUD NZD CNY HKD SGD INR BRL MXN ZAR KRW SEK NOK DKK PLN TRY".split(
    " "
  )
const selected =
  "aria-pressed:border-[var(--badge-info-fg)] aria-pressed:bg-[var(--badge-info-bg)] aria-pressed:text-[var(--badge-info-fg)]"

function FieldError({ id, message }: { id: string; message?: string }) {
  return (
    message && (
      <p
        role="alert"
        id={id}
        className="flex items-start gap-1.5 text-xs text-destructive"
      >
        <CircleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0" />
        {message}
      </p>
    )
  )
}

function CurrencyPicker({
  item,
  lang,
  onChange,
  error,
}: Pick<Props, "item" | "lang" | "onChange"> & { error?: string }) {
  const t = signalFieldCopy[lang]
  const id = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const codes = query.trim()
    ? currencyCodes.filter((code) => code.includes(query.trim().toUpperCase()))
    : [...new Set([...commonCodes, ...item.currencies])]
  return (
    <>
      <Collapsible
        open={open}
        onOpenChange={setOpen}
        className="grid min-w-0 gap-1.5"
      >
        <CollapsibleTrigger
          render={<Button variant="outline" type="button" />}
          className="min-w-0 justify-between"
          aria-invalid={!!error}
          aria-describedby={error ? id : undefined}
        >
          <span className="truncate">
            {item.currencies.join(" · ") || t.choose}
          </span>
          {open ? (
            <Minus data-icon="inline-end" />
          ) : (
            <Plus data-icon="inline-end" />
          )}
        </CollapsibleTrigger>
        <CollapsibleContent className="grid min-w-0 gap-1.5">
          <label className="grid gap-1 font-medium">
            {t.search}
            <Input
              type="search"
              autoComplete="off"
              placeholder={t.searchExample}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.preventDefault()
              }}
            />
          </label>
          {codes.length ? (
            <ToggleGroup
              multiple
              variant="outline"
              spacing={1.5}
              value={item.currencies}
              aria-label={t.currencies}
              className="grid max-h-48 w-full grid-cols-[repeat(auto-fit,minmax(3.125rem,1fr))] overflow-y-auto p-1"
              onValueChange={(currencies) => onChange({ ...item, currencies })}
            >
              {codes.map((code) => (
                <ToggleGroupItem
                  key={code}
                  value={code}
                  className={`px-1 text-xs ${selected}`}
                >
                  {code}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          ) : (
            <p role="status" className="text-muted-foreground">
              {t.noMatch}
            </p>
          )}
        </CollapsibleContent>
      </Collapsible>
      <FieldError id={id} message={error} />
    </>
  )
}

function Duration({
  label,
  value,
  windowSide,
  lang,
  onChange,
  error,
}: {
  label: string
  value: string
  windowSide?: boolean
  lang: AppLocale
  onChange: (value: string) => void
  error?: string
}) {
  const t = signalFieldCopy[lang]
  const id = useId()
  const choices = windowSide ? [0, ...presets] : presets
  const [custom, setCustom] = useState(
    !choices.some((n) => String(n) === value)
  )
  return (
    <div className="grid min-w-0 content-start gap-1.5">
      <span className="font-medium">{label}</span>
      <AlertSelect
        label={label}
        value={custom ? "custom" : value}
        options={[
          ...choices.map((n) => ({
            value: String(n),
            label: n < 60 ? n + " " + t.minutes : n / 60 + " " + t.hours,
          })),
          { value: "custom", label: t.custom },
        ]}
        invalid={!!error && !custom}
        describedBy={error ? id : undefined}
        onChange={(next) => {
          setCustom(next === "custom")
          if (next !== "custom") onChange(next)
        }}
      />
      {custom && (
        <label className="flex min-w-0 items-center gap-1.5">
          <Input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder={t.example}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-label={label + " (" + t.minutes + ")"}
            aria-invalid={!!error}
            aria-describedby={error ? id : undefined}
          />
          {t.minutes}
        </label>
      )}
      <FieldError id={id} message={error} />
    </div>
  )
}

export function SignalFields({
  item,
  lang,
  simple,
  onChange,
  serverField,
}: Props) {
  const t = signalFieldCopy[lang]
  const id = useId()
  const op = item.operator
  const errors = signalErrors(item)
  const issue = (
    field:
      | "scope"
      | "currencies"
      | "impacts"
      | "duration"
      | "beforeMinutes"
      | "afterMinutes",
    message: string
  ) =>
    errors.has(field)
      ? message
      : serverField ===
          "condition." + (field === "duration" ? "minutes" : field)
        ? copy[lang].invalidField
        : undefined
  const impactError = issue("impacts", t.requiredImpacts)
  const scopeError = issue("scope", copy[lang].invalidField)
  const empty =
    /^0+$/.test(item.beforeMinutes) && /^0+$/.test(item.afterMinutes)
  const signal = [
    ...signalOperators.marketEvent,
    ...signalOperators.calendar,
  ].find((value) => value === op)
  const hint =
    signal && (simple || signal === "eventWindow") ? t[signal] : undefined
  return (
    <>
      {conditionType(op) === "calendar" && (
        <>
          <div className="grid min-w-0 gap-1.5 text-xs">
            <span className="font-medium">{t.scope}</span>
            <AlertSelect
              label={t.scope}
              value={item.scope}
              invalid={!!scopeError}
              describedBy={scopeError ? id + "scope" : undefined}
              options={scopes.map((value) => ({
                value,
                label:
                  value === "RELATED_TO_ASSET"
                    ? copy[lang].relatedAsset
                    : t.selectedCurrencies,
              }))}
              onChange={(scope) =>
                onChange({ ...item, scope: scope as Leaf["scope"] })
              }
            />
            <FieldError id={id + "scope"} message={scopeError} />
            {item.scope === "SELECTED_CURRENCIES" && (
              <CurrencyPicker
                item={item}
                lang={lang}
                onChange={onChange}
                error={issue("currencies", t.requiredCurrencies)}
              />
            )}
          </div>
          <div className="grid min-w-0 gap-1.5 text-xs">
            <span className="font-medium">{t.impacts}</span>
            <ToggleGroup
              multiple
              variant="outline"
              value={item.impacts}
              spacing={1.5}
              className="grid w-full grid-cols-3 aria-invalid:ring-1 aria-invalid:ring-destructive"
              aria-label={t.impacts}
              aria-invalid={!!impactError}
              aria-describedby={impactError ? id + "impacts" : undefined}
              onValueChange={(values) =>
                onChange({
                  ...item,
                  impacts: impacts.filter((v) => values.includes(v)),
                })
              }
            >
              {impacts.map((value) => (
                <ToggleGroupItem
                  key={value}
                  value={value}
                  className={`px-1 text-xs ${selected}`}
                >
                  {item.impacts.includes(value) && (
                    <Check
                      aria-hidden
                      data-icon="inline-start"
                      className="size-3"
                    />
                  )}
                  {copy[lang][value]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <FieldError id={id + "impacts"} message={impactError} />
          </div>
        </>
      )}
      {op === "eventWindow" ? (
        <div className="grid min-w-0 grid-cols-2 gap-1.5 text-xs">
          {(["beforeMinutes", "afterMinutes"] as const).map((field) => (
            <Duration
              key={field}
              windowSide
              label={t[field]}
              lang={lang}
              value={item[field]}
              onChange={(value) => onChange({ ...item, [field]: value })}
              error={
                empty
                  ? field === "afterMinutes"
                    ? t.emptyWindow
                    : undefined
                  : issue(field, t.invalidWindow)
              }
            />
          ))}
        </div>
      ) : (
        usesDuration(op) && (
          <div className="text-xs">
            <Duration
              lang={lang}
              label={
                op === "upcoming"
                  ? t.ahead
                  : op === "beforeRelease"
                    ? t.reminder
                    : t.lookback
              }
              value={item.duration}
              onChange={(duration) => onChange({ ...item, duration })}
              error={issue("duration", t.invalidDuration)}
            />
          </div>
        )
      )}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </>
  )
}
