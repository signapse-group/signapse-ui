import { useId, useState } from "react"
import {
  Calendar,
  CandlestickChart,
  Check,
  Clock,
  Crosshair,
  Equal,
  MoveHorizontal,
  Newspaper,
  Plus,
  TrendingUp,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { AppLocale } from "@/app/lib/i18n/config"
import { AlertSelect } from "../alert-select"
import { copy } from "./copy"
import { SignalFields } from "./signal-fields"
import { signalFieldCopy } from "./signal-field-copy"
import {
  type Leaf,
  type Operator,
  type PickTarget,
  type Kind,
  conditionType,
  isEvent,
  operators,
  fields,
  intervals,
  fieldError,
} from "./model"

const typeIcons = {
  level: <Plus />,
  zone: <Equal />,
  movement: <TrendingUp />,
  candle: <CandlestickChart />,
  marketEvent: <Newspaper />,
  calendar: <Calendar />,
}
const signalIcons = {
  newEvent: <Newspaper />,
  withinLast: <Clock />,
  beforeRelease: <Clock />,
  released: <Check />,
  upcoming: <Calendar />,
  recentlyReleased: <Clock />,
  eventWindow: <MoveHorizontal />,
}

type Props = {
  item: Leaf
  lang: AppLocale
  currency: string
  allowEvent: boolean
  hasEvent?: boolean
  simple: boolean
  onChange: (next: Leaf) => void
  serverField?: string
  onPick?: (target: PickTarget) => void
}
export function ConditionFields({
  item,
  lang,
  currency,
  allowEvent,
  hasEvent,
  simple,
  onChange,
  serverField,
  onPick,
}: Props) {
  const id = useId()
  const t = copy[lang],
    op = item.operator,
    kind = conditionType(op),
    inputs = fields(op)
  const changeOperator = (operator: Operator) =>
    onChange({ ...item, operator, not: !isEvent(operator) && item.not })
  const signal = kind === "marketEvent" || kind === "calendar"
  const s = signalFieldCopy[lang]
  const note =
    signal && !allowEvent
      ? [
          hasEvent ? s.eventLimit : s.stateOnly,
          kind === "marketEvent" ? s.marketTip : s.calendarTip,
        ].join(" ")
      : undefined
  const hint =
    op === "touch"
      ? t.touchHint
      : op === "crossAbove"
        ? t.aboveHint
        : op === "crossBelow"
          ? t.belowHint
          : kind === "movement"
            ? t.movementHint
            : kind === "zone"
              ? t.zoneHint
              : kind === "candle"
                ? t.candleHint
                : t.latest
  const intervalLabel = kind === "movement" ? t.period : t.tf
  const [bound, setBound] = useState<"lower" | "upper">()
  const pick =
    inputs[0] === "lower"
      ? (bound ?? (item.lower && !item.upper ? "upper" : "lower"))
      : inputs[0]
  const selectors = (
    <div
      className={
        signal
          ? "grid min-w-0 gap-1.5 @min-[314px]:grid-cols-2"
          : "grid min-w-0 gap-1.5 @min-[314px]:grid-cols-[42%_minmax(0,1fr)]"
      }
    >
      <AlertSelect
        label={t.type}
        value={kind}
        options={(Object.keys(operators) as Kind[]).map((value) => ({
          value,
          label: t[value],
          icon: typeIcons[value],
          separator: value === "marketEvent",
        }))}
        onChange={(key) => {
          const operator = operators[key as Kind].find(
            (x) => allowEvent || !isEvent(x)
          )
          if (operator) changeOperator(operator)
        }}
      />
      <AlertSelect
        label={t.operator}
        note={note}
        value={op}
        options={operators[kind].map((value) => ({
          value,
          label: t[value],
          disabled: !allowEvent && isEvent(value),
          icon:
            value in signalIcons
              ? signalIcons[value as keyof typeof signalIcons]
              : undefined,
          separator: value === "upcoming" || value === "withinLast",
        }))}
        onChange={(next) => changeOperator(next as Operator)}
      />
    </div>
  )
  if (signal)
    return (
      <div className="@container grid min-w-0 gap-2">
        {selectors}
        <SignalFields
          item={item}
          lang={lang}
          simple={simple}
          serverField={serverField}
          onChange={onChange}
        />
      </div>
    )
  return (
    <div className="@container grid gap-2">
      {selectors}
      <div className="flex min-w-0 flex-wrap items-end gap-1.5 text-xs">
        {inputs.map((field) => {
          const error =
            fieldError(item, field) ??
            (serverField === "condition." + field ? "invalidField" : undefined)
          const fieldId = id + field
          return (
            <div key={field} className="grid min-w-20 flex-1 gap-1.5">
              <label htmlFor={fieldId} className="font-medium">
                {t[field]}
                {field === "price" ? " (" + currency + ")" : ""}
              </label>
              <Input
                id={fieldId}
                onFocus={() => {
                  if (field === "lower" || field === "upper") setBound(field)
                }}
                aria-invalid={!!error}
                aria-describedby={error ? fieldId + "-error" : undefined}
                type="text"
                autoComplete="off"
                inputMode="decimal"
                placeholder={lang === "vi" ? "0,00" : "0.00"}
                value={
                  lang === "vi" ? item[field].replace(".", ",") : item[field]
                }
                onChange={(e) =>
                  onChange({
                    ...item,
                    [field]:
                      lang === "vi"
                        ? e.target.value.replace(",", ".")
                        : e.target.value,
                  })
                }
              />
            </div>
          )
        })}
        {kind === "movement" && (
          <div className="grid w-20 gap-1.5">
            <span className="font-medium">{t.unit}</span>
            <AlertSelect
              label={t.unit}
              value={item.unit}
              options={[
                { value: "%", label: "%" },
                { value: "price", label: currency },
              ]}
              onChange={(unit) =>
                onChange({ ...item, unit: unit as Leaf["unit"] })
              }
            />
          </div>
        )}
        {(kind === "movement" || kind === "candle") && (
          <div className="grid w-20 gap-1.5">
            <span className="font-medium">{intervalLabel}</span>
            <AlertSelect
              label={intervalLabel}
              value={item.interval}
              options={intervals.map((value) => ({ value, label: value }))}
              onChange={(interval) =>
                onChange({ ...item, interval: interval as Leaf["interval"] })
              }
            />
          </div>
        )}
        {op === "closes" && (
          <span className="mb-1.5 text-xs font-normal text-muted-foreground">
            {t.confirmed}
          </span>
        )}
        {onPick && pick && pick !== "change" && (
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={t.pick}
            title={t.pick + " · " + t[pick]}
            onClick={() => onPick({ id: item.id, field: pick })}
          >
            <Crosshair />
          </Button>
        )}
      </div>
      {inputs.map((field) => {
        const error =
          fieldError(item, field) ??
          (serverField === "condition." + field ? "invalidField" : undefined)
        return (
          error && (
            <p
              key={field}
              role="alert"
              className="text-xs text-destructive"
              id={id + field + "-error"}
            >
              {t[field]} · {t[error]}
            </p>
          )
        )
      })}
      {simple && op !== "closes" && (
        <p className="text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  )
}
