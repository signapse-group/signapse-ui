import {
  AU,
  CA,
  CH,
  CN,
  EU,
  GB,
  JP,
  NZ,
  US,
} from "country-flag-icons/react/3x2"

const flagProps = {
  "aria-hidden": true,
  className: "size-full",
  preserveAspectRatio: "xMidYMid slice",
} as const
const CURRENCY_FLAGS = new Map(
  Object.entries({
    AUD: <AU {...flagProps} />,
    CAD: <CA {...flagProps} />,
    CHF: <CH {...flagProps} />,
    CNY: <CN {...flagProps} />,
    EUR: <EU {...flagProps} />,
    GBP: <GB {...flagProps} />,
    JPY: <JP {...flagProps} />,
    NZD: <NZ {...flagProps} />,
    USD: <US {...flagProps} />,
  })
)

export function CurrencyFlag({
  code,
  compact = false,
}: {
  code: string
  compact?: boolean
}) {
  const flag = CURRENCY_FLAGS.get(code.trim().toUpperCase())
  return flag ? (
    <span
      className={
        compact
          ? "size-3.5 shrink-0 overflow-hidden rounded-full ring-1 ring-border"
          : "size-4 shrink-0 overflow-hidden rounded-full ring-1 ring-border md:size-[18px]"
      }
    >
      {flag}
    </span>
  ) : null
}
