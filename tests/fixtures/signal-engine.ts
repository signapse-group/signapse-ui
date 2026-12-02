import type { MarketChartTimeframe } from "@/app/lib/market-charts/definitions"
import type {
  SignalEnginePollResponse,
  SignalEngineScenario,
} from "@/app/lib/signal-engine/definitions"

const scenario: SignalEngineScenario = {
  score: 0,
  emaPoints: 0,
  bollingerPoints: 0,
  timeline: {
    supportGrade: 0,
    supportReference: null,
    supportRationale: "none",
    oppositionGrade: 0,
    oppositionReference: null,
    oppositionRationale: "none",
    points: 0,
  },
  basisZone: {
    source: "VALID_ZONE",
    zoneId: "z1",
    lowerPrice: 100,
    upperPrice: 105,
    rationale: "support",
  },
  entryCondition: {
    mode: "ENTRY_ZONE",
    confirmation: null,
    priceLimit: null,
    skipCondition: "Zone breaks",
    rationale: "Enter at support",
  },
  stopLoss: 95,
  takeProfit: 115,
  rationale: "fixture",
  evidenceRefs: [],
}

export function signalEngineResponse(
  assetId = 101,
  timeframe: MarketChartTimeframe = "1m"
): SignalEnginePollResponse {
  return {
    status: "READY",
    missingInputs: [],
    errorCode: null,
    assessment: {
      id: 1,
      assetId,
      timeframe,
      scoredAt: "2026-12-01T12:00:00Z",
      newsRevision: 2,
      pair: {
        schemaVersion: "SIGNAL_ENGINE_ASSESSMENT_V1",
        status: "COMPLETE",
        snapshotIdentity: {
          assetId,
          symbol: assetId === 101 ? "BTC/USDT" : "XAUUSD",
          timeframe,
          asOfTime: "2026-12-01T12:00:00Z",
        },
        buy: structuredClone(scenario),
        sell: {
          ...structuredClone(scenario),
          score: 65,
          entryCondition: {
            mode: "WATCH_ZONE",
            confirmation: "Candle closes below resistance",
            priceLimit: 110,
            skipCondition: "Price falls below 110",
            rationale: "Watch resistance",
          },
        },
        missingInputs: [],
      },
    },
  }
}
