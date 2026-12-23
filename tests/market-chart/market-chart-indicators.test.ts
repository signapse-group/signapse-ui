// @vitest-environment jsdom
import { describe, expect, it } from "vitest"
import { getSupportedIndicators } from "klinecharts"
import { applyChoice } from "@/lib/consent"
import {
  defaults,
  groups,
  isSignapse,
  loadIndicators,
  names,
  unavailable,
  validParams,
} from "@/app/[lang]/(main)/market-charts/market-chart-indicators"

describe("market chart indicator catalog", () => {
  it("covers every installed KLineChart indicator and both extensions once", () => {
    expect(names.filter((n) => !isSignapse(n)).sort()).toEqual(
      getSupportedIndicators()
        .filter((n) => !["ATR", "ICHIMOKU"].includes(n))
        .sort()
    )
    expect(names.filter(isSignapse).sort()).toEqual(["ATR", "ICHIMOKU"])
    for (const name of names)
      expect(validParams(name, defaults[name]), name).toBe(true)
  })
  it("requires volume for all six volume indicators and turnover for AVP", () => {
    expect(names.filter((name) => unavailable(name, false))).toEqual(
      groups.volume
    )
    expect(names.filter((name) => unavailable(name, true))).toEqual(["AVP"])
  })
  it("validates the shape of fixed and multi-line calculations", () => {
    expect(validParams("MA", [])).toBe(false)
    expect(validParams("RSI", [14])).toBe(true)
    expect(validParams("BOLL", [20, 2.5])).toBe(true)
    expect(validParams("ATR", [1.2])).toBe(false)
    expect(validParams("MACD", [26, 12, 9])).toBe(false)
    expect(validParams("ICHIMOKU", [9, 26, 52, 0])).toBe(false)
    expect(validParams("SAR", [2, 2, 101])).toBe(false)
  })
  it("restores independent instances while ignoring corrupt preferences", () => {
    const key = "signapse:market-charts:indicators:v1:11"
    applyChoice({
      preferences: true,
      analytics: false,
      version: 1,
      time: 10,
      since: 10,
    })
    try {
      const first = {
        name: "RSI",
        id: crypto.randomUUID(),
        calcParams: [14],
        visible: false,
        lines: [{ color: "#0011ff", size: 2 }],
      }
      const second = {
        ...first,
        id: crypto.randomUUID(),
        calcParams: [7],
        visible: true,
      }
      localStorage.setItem(
        key,
        JSON.stringify([
          first,
          second,
          first,
          { ...first, id: crypto.randomUUID(), calcParams: [-1] },
          null,
        ])
      )
      expect(loadIndicators(key)).toEqual([first, second])
      expect(loadIndicators(key + "2")).toEqual([])
      localStorage.setItem(key, "invalid")
      expect(loadIndicators(key)).toEqual([])
    } finally {
      applyChoice(null)
    }
  })
})
