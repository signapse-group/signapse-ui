import { telegramCatalogEn, telegramCatalogVi } from "./telegram-catalog"
import { telegramConditionEn, telegramConditionVi } from "./telegram-condition"

export const telegramSampleFormat = {
  en: {
    ai: "[AI content preview]",
    names: telegramCatalogEn.names,
    stance: telegramConditionEn.codes,
    defaults: {
      MISSING: "Insufficient data.",
      NO_SIGNAL: "No matching signal.",
      NO_EVENT: "No matching event.",
    },
    PIVOT_CLUSTER: "high/low cluster",
    RANGE_BOUNDARY_FALLBACK: "20-candle boundary",
  },
  vi: {
    ai: "[Nội dung AI minh họa]",
    names: telegramCatalogVi.names,
    stance: telegramConditionVi.codes,
    defaults: {
      MISSING: "Chưa đủ dữ liệu.",
      NO_SIGNAL: "Không có tín hiệu phù hợp.",
      NO_EVENT: "Không có sự kiện phù hợp.",
    },
    PIVOT_CLUSTER: "cụm đỉnh/đáy",
    RANGE_BOUNDARY_FALLBACK: "biên 20 nến",
  },
}
