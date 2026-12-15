import type {
  SignalEngineAssessment,
  SignalEngineSendRequest,
} from "@/app/lib/signal-engine/definitions"

type Direction = "BUY" | "SELL"
export type SignalDraft = {
  mode: "ENTRY_ZONE" | "WATCH_ZONE"
  lowerPrice: string
  upperPrice: string
  confirmation: string
  priceLimit: string
  stopLoss: string
  takeProfit: string
}
export type SignalDraftSnapshot = {
  assessment: SignalEngineAssessment
  direction: Direction
  initial: SignalDraft
  values: SignalDraft
}

export function createSignalDraft(
  assessment: SignalEngineAssessment,
  direction: Direction,
  formatPrice: (value: number) => string
): SignalDraftSnapshot {
  const scenario =
    direction === "BUY" ? assessment.pair.buy : assessment.pair.sell
  const initial: SignalDraft = {
    mode: scenario.entryCondition.mode,
    lowerPrice: formatPrice(scenario.basisZone.lowerPrice),
    upperPrice: formatPrice(scenario.basisZone.upperPrice),
    confirmation: scenario.entryCondition.confirmation ?? "",
    priceLimit:
      scenario.entryCondition.priceLimit === null
        ? ""
        : formatPrice(scenario.entryCondition.priceLimit),
    stopLoss: formatPrice(scenario.stopLoss),
    takeProfit: formatPrice(scenario.takeProfit),
  }
  return { assessment, direction, initial, values: { ...initial } }
}

export function signalDraftEdit(
  snapshot: SignalDraftSnapshot
): NonNullable<SignalEngineSendRequest["edit"]> {
  const { initial, values } = snapshot
  const edit: NonNullable<SignalEngineSendRequest["edit"]> = {}
  if (values.mode !== initial.mode) edit.mode = values.mode
  for (const key of [
    "lowerPrice",
    "upperPrice",
    "stopLoss",
    "takeProfit",
  ] as const) {
    if (values[key] !== initial[key]) edit[key] = values[key]
  }
  if (values.mode === "WATCH_ZONE") {
    if (values.confirmation !== initial.confirmation)
      edit.confirmation = values.confirmation
    if (values.priceLimit !== initial.priceLimit)
      edit.priceLimit = values.priceLimit
  }
  return edit
}

export function isSignalDraftDirty(snapshot: SignalDraftSnapshot): boolean {
  return (
    Object.keys(signalDraftEdit(snapshot)).length > 0 ||
    snapshot.values.confirmation !== snapshot.initial.confirmation ||
    snapshot.values.priceLimit !== snapshot.initial.priceLimit
  )
}
