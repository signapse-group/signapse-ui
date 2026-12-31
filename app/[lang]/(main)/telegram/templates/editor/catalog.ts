import {
  telegramCatalogEn,
  telegramCatalogVi,
} from "@/app/lib/i18n/dictionaries/telegram-catalog"

export type VariableId = keyof typeof telegramCatalogVi.names
export type VariableOptionsModel = readonly {
  key: string
  label: string
  choices: readonly { value: string; label: string }[]
  defaultValue: string
}[]

export const variableIds = Object.keys(telegramCatalogVi.names) as VariableId[]
export function isVariableId(value: unknown): value is VariableId {
  return (
    typeof value === "string" && Object.hasOwn(telegramCatalogVi.names, value)
  )
}
export function isAiVariable(id: VariableId) {
  return id >= "V26"
}

export const frequentVariables: VariableId[] = [
  "V01",
  "V07",
  "V10",
  "V26",
  "V28",
  "V17",
  "V18",
  "V30",
]
export const otherVariables = variableIds.filter(
  (id) => !frequentVariables.includes(id)
)

const aliases: Record<VariableId, string> = {
  V01: "ticker code pair cặp tiền ký hiệu",
  V02: "instrument name tên sản phẩm",
  V03: "class category nhóm phân loại",
  V04: "calendar day ngày tháng",
  V05: "clock giờ phút",
  V06: "timezone utc gmt",
  V07: "quote spot last giá mới nhất giá thị trường",
  V08: "unit currency tiền tệ đồng tiền",
  V09: "timestamp last updated lúc báo giá",
  V10: "signal sentiment bias buy sell wait tín hiệu mua bán chờ",
  V11: "period duration range thời hạn số ngày",
  V12: "direction trend h4 d1 chiều",
  V13: "movement fluctuation h4 d1 dao động",
  V14: "combined trend consensus xu thế chung",
  V15: "breakout h4 bứt phá",
  V16: "confirmation h1 xác nhận",
  V17: "support levels vùng đỡ",
  V18: "resistance levels vùng cản",
  V19: "retest test zones kiểm tra lại",
  V20: "economic calendar news tin tức lịch kinh tế",
  V21: "announcement event time lịch công bố",
  V22: "importance impact độ quan trọng",
  V23: "estimate expected consensus dự đoán",
  V24: "prior previous thực tế trước đó",
  V25: "scenario trigger invalidation kịch bản điều kiện",
  V26: "summary outlook tóm tắt toàn cảnh",
  V27: "catalyst fundamentals yếu tố tác động",
  V28: "technicals ta chart biểu đồ",
  V29: "scalp short term lướt sóng ngắn hạn",
  V30: "risk watchlist caution cảnh báo lưu ý",
}
function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("đ", "d")
    .trim()
}

const keywords = new Map(
  variableIds.map((id) => [
    id,
    normalize(
      [
        id,
        telegramCatalogVi.names[id],
        telegramCatalogEn.names[id],
        aliases[id],
        isAiVariable(id) ? "AI" : "",
      ].join(" ")
    ),
  ])
)

export function matchesVariable(id: VariableId, search: string) {
  const text = keywords.get(id) ?? ""
  return normalize(search)
    .split(/\s+/)
    .every((word) => text.includes(word))
}
