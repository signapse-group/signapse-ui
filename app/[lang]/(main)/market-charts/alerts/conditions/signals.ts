import type { Leaf, Operator } from "./model"

// Published AlertCondition codes include non-ISO entries such as WORLD.
export const currencyCodes =
  "ADP AED AFA AFN ALL AMD ANG AOA ARS ATS AUD AWG AYM AZM AZN BAM BBD BDT BEF BGL BGN BHD BIF BMD BND BOB BOV BRL BSD BTC BTN BWP BYB BYN BYR BZD CAD CDF CHE CHF CHW CLF CLP CNY COP COU CRC CSD CUC CUP CVE CYP CZK DEM DJF DKK DOP DZD EEK EGP ERN ESP ETB ETH EUR FIM FJD FKP FRF GBP GEL GHC GHS GIP GMD GNF GRD GTQ GWP GYD HKD HNL HRK HTG HUF IDR IEP ILS INR IQD IRR ISK ITL JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LTL LUF LVL LYD MAD MDL MGA MGF MKD MMK MNT MOP MRO MRU MTL MUR MVR MWK MXN MXV MYR MZM MZN NAD NGN NIO NLG NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PTE PYG QAR ROL RON RSD RUB RUR RWF SAR SBD SCR SDD SDG SEK SGD SHP SIT SKK SLE SLL SOS SRD SRG SSP STD STN SVC SYP SZL THB TJS TMM TMT TND TOP TPE TRL TRY TTD TWD TZS UAH UGX USD USN USS UYI UYU UZS VEB VED VEF VES VND VUV WORLD WST XAD XAF XAG XAU XBA XBB XBC XBD XCD XCG XDR XFO XFU XOF XPD XPF XPT XSU XTS XUA XXX YER YUM ZAR ZMK ZMW ZWD ZWG ZWL ZWN ZWR".split(
    " "
  )
export const impacts = ["HIGH", "MEDIUM", "LOW"] as const
export const scopes = ["RELATED_TO_ASSET", "SELECTED_CURRENCIES"] as const
export const signalOperators = {
  marketEvent: ["newEvent", "withinLast"],
  calendar: [
    "beforeRelease",
    "released",
    "upcoming",
    "recentlyReleased",
    "eventWindow",
  ],
} as const
export function usesDuration(op: Operator) {
  return [
    "withinLast",
    "beforeRelease",
    "upcoming",
    "recentlyReleased",
  ].includes(op)
}
export function signalErrors(item: Leaf) {
  const invalid = new Set<keyof Leaf>()
  const minutes = (value: string, min: number) =>
    /^\d+$/.test(value) && Number(value) >= min && Number(value) <= 1440
  const distinct = (values: string[], options: readonly string[]) =>
    values.length &&
    new Set(values).size === values.length &&
    values.every((v) => options.includes(v))
  if (usesDuration(item.operator) && !minutes(item.duration, 1))
    invalid.add("duration")
  if (!signalOperators.calendar.some((op) => op === item.operator))
    return invalid
  if (item.operator === "eventWindow") {
    const empty =
      Number(item.beforeMinutes) === 0 && Number(item.afterMinutes) === 0
    for (const key of ["beforeMinutes", "afterMinutes"] as const)
      if (empty || !minutes(item[key], 0)) invalid.add(key)
  }
  if (!scopes.includes(item.scope)) invalid.add("scope")
  if (!distinct(item.impacts, impacts)) invalid.add("impacts")
  if (
    item.scope === "SELECTED_CURRENCIES" &&
    !distinct(item.currencies, currencyCodes)
  )
    invalid.add("currencies")
  return invalid
}
