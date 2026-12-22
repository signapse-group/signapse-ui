import type { AppLocale } from "@/app/lib/i18n/config"
import { levelRule, singleRule } from "../conditions/model"
import type { AlertRow, ManagerFilter, ManagerState } from "./model"

export function managerFixture(scenario: string, lang: AppLocale) {
  const label = (en: string, vi: string) => (lang === "vi" ? vi : en)
  const btc = "BTC/USDT",
    eth = "ETH/USDT"
  const completed = scenario === "completed"
  const cooldown = scenario === "paused-cooldown"
  const missing = scenario === "missing"
  const crypto = scenario === "crypto"
  const all = ["all", "over"].includes(scenario)
  const removed = ["removed", "watchlist-full"].includes(scenario)
  const negated = ["not-match", "not-fail"].includes(scenario)
  const chartAsset = crypto ? eth : missing ? "SPY" : btc
  const base: AlertRow = {
    id: "breakout",
    asset: btc,
    source: "Binance Spot",
    timeZone: "Asia/Ho_Chi_Minh",
    name: label("Breakout confirmation", "Xác nhận phá ngưỡng"),
    status: "active",
    rule: levelRule("97000", "crossAbove"),
    frequency: "every",
    cooldown: "5m",
    telegram: false,
  }
  const zone = (lower: string, upper: string) =>
    singleRule({ operator: "enters", lower, upper })
  const down = scenario === "down"
  const moves = scenario === "moves"
  const momentum: AlertRow = {
    ...base,
    id: "momentum",
    name: label("BTC momentum", "Động lượng BTC"),
    status: scenario === "paused" ? "paused" : "active",
    rule: singleRule({
      operator: down ? "down" : moves ? "moves" : "up",
      change: moves ? "1500" : "2",
      unit: moves ? "price" : "%",
      not: negated,
    }),
    movement: {
      reference: down ? 98000 : scenario === "not-fail" ? 94000 : 95140,
      latest: 96320,
      referenceTime: "15:55 UTC",
      latestTime: "16:00 UTC",
      matched: scenario === "not-match",
    },
    cooldownUntil: completed ? "16:05 UTC" : undefined,
  }
  let rows: AlertRow[] = [
    {
      ...base,
      telegram: !completed && !cooldown,
      status: completed ? "completed" : "active",
      completedWhileEditing: completed,
      frequency: completed ? "once" : "every",
      cooldownUntil: cooldown ? "16:16 UTC" : undefined,
      cooldown: cooldown ? "15m" : "5m",
      rule: completed ? levelRule("99000", "crossAbove") : base.rule,
    },
    momentum,
    {
      ...base,
      id: "morning",
      name: label("Morning range", "Vùng giá buổi sáng"),
      status: "expired",
      rule: singleRule({ operator: "exits", lower: "95000", upper: "96500" }),
      expiresAt: "2026-12-21T22:00:00+07:00",
    },
    {
      ...base,
      id: "retest",
      name: label("Retest support", "Kiểm tra hỗ trợ"),
      rule: zone("95000", "95600"),
      frequency: "once",
      telegram: true,
    },
    {
      ...base,
      id: "outside",
      name: label("Outside the range", "Ngoài vùng giá"),
      status: "paused",
      rule: singleRule({ operator: "outside", lower: "94400", upper: "98000" }),
    },
    {
      ...base,
      id: "close",
      name: label("BTC breakout", "BTC vượt ngưỡng"),
      status: "completed",
      frequency: "once",
      rule: singleRule({ operator: "closesAbove", price: "97000" }),
    },
    {
      ...base,
      id: "eth",
      asset: eth,
      name: label("ETH resistance", "Kháng cự ETH"),
      rule: levelRule("3450", "crossAbove"),
    },
    {
      ...base,
      id: "pullback",
      asset: eth,
      name: label("ETH pullback", "ETH điều chỉnh"),
      rule: zone("3150", "3200"),
    },
    {
      ...base,
      id: "removed",
      asset: "AAPL",
      source: "NASDAQ",
      name: "AAPL",
      status: "paused",
      inWatchlist: false,
      rule: levelRule("270"),
    },
  ]
  if (all) {
    rows.push(
      ...["SOL", "BNB", "ADA", "XRP", "AVAX"].map((symbol, index) => ({
        ...base,
        id: symbol,
        name: symbol,
        asset: symbol + "/USDT",
        rule: levelRule(["150", "620", "1", "3", "18"][index]),
      })),
      {
        ...base,
        id: "daily",
        asset: eth,
        name: "ETH",
        status: "completed",
        rule: singleRule({ operator: "closes", interval: "1h" }),
      }
    )
  }
  if (missing) {
    const spy = { ...base, asset: "SPY", source: "NYSE Arca" }
    rows = [
      {
        ...momentum,
        asset: spy.asset,
        source: spy.source,
        name: label("SPY momentum", "Động lượng SPY"),
        rule: singleRule({ operator: "up", change: "5" }),
        movement: {
          reference: null,
          latest: 695,
          referenceTime: "14:26 UTC",
          latestTime: "14:31 UTC",
          matched: null,
        },
      },
      ...["resistance", "pullback", "range exit", "close"].map(
        (name, index): AlertRow => ({
          ...spy,
          id: name,
          name:
            lang === "vi"
              ? [
                  "Kháng cự SPY",
                  "SPY điều chỉnh",
                  "SPY rời vùng",
                  "Đóng nến SPY",
                ][index]
              : "SPY " + name,
          status: "paused",
          rule: [
            levelRule("700", "crossAbove"),
            zone("680", "686"),
            singleRule({ operator: "exits", lower: "680", upper: "700" }),
            singleRule({ operator: "closes" }),
          ][index],
        })
      ),
    ]
  }
  if (crypto)
    rows = [
      {
        ...base,
        id: "eth",
        asset: eth,
        name: label("ETH range", "Vùng giá ETH"),
        rule: zone("3350", "3400"),
      },
      base,
      momentum,
    ]
  if (cooldown)
    rows = rows.map((row) =>
      row.status === "active" ? { ...row, status: "paused" } : row
    )
  if (scenario === "long") rows[0].name = rows[0].name.repeat(7)
  const state: ManagerState =
    scenario === "loading" ||
    scenario === "error" ||
    scenario === "unavailable" ||
    scenario === "permission"
      ? scenario
      : "ready"
  if (scenario === "empty" || state !== "ready") rows = []
  const filter: ManagerFilter = {
    asset: all ? "all" : removed ? "AAPL" : chartAsset,
    status: "all",
  }
  const usage = {
    workspace: crypto ? "Crypto Desk" : "US Market Watch",
    active: rows.filter((row) => row.status === "active").length,
    limit: 5,
  }
  const selectedId =
    scenario === "focus"
      ? "breakout"
      : missing ||
          negated ||
          moves ||
          down ||
          scenario === "movement" ||
          scenario === "paused"
        ? "momentum"
        : null
  return { rows, filter, usage, state, selectedId, chartAsset }
}
