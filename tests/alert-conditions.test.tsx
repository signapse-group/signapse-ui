// @vitest-environment jsdom
import { useState } from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  Conditions,
  ConditionPreview,
  conditionName,
  isAdvanced,
  leaves,
  levelRule,
  operators,
  singleRule,
  validRule,
  setPickedPrice,
  type Rule,
} from "@/app/[lang]/(main)/market-charts/alerts/conditions"
import {
  fixtureRule,
  fixturePreview,
} from "@/app/[lang]/(main)/market-charts/alerts/conditions/fixtures"

afterEach(cleanup)
const shared = { lang: "en", asset: "BTC/USDT" } as const
function Example({ scenario = "create" }) {
  const [value, onChange] = useState(fixtureRule(scenario))
  const props = {
    ...shared,
    value,
    preview: fixturePreview(scenario, value, "en"),
  }
  return (
    <>
      <ConditionPreview {...props} />
      <Conditions
        {...props}
        advancedEnabled
        onChange={onChange}
        onPick={() => {}}
      />
      <output>{conditionName(value, shared.asset, "en")}</output>
    </>
  )
}
const button = (name: string | RegExp) => screen.getByRole("button", { name })

describe("Condition editor", () => {
  it("keeps child NOT independent and retains the event when all filters are removed", () => {
    render(<Example scenario="nested" />)
    expect(screen.getByText("False → True")).toBeVisible()
    expect(button("Negate Group C3, C4")).toHaveAttribute(
      "aria-pressed",
      "true"
    )
    fireEvent.click(button("Negate Group"))
    expect(button("Negate Group C3, C4")).toHaveAttribute(
      "aria-pressed",
      "true"
    )
    fireEvent.click(button("Remove Group C3, C4"))
    fireEvent.click(button("Remove C2"))
    expect(screen.getByLabelText("Type")).toHaveFocus()
    expect(screen.queryByText("Live condition preview")).toBeNull()
    expect(screen.getByText("Closes")).toBeVisible()
  })
  it("configures the right inputs and chart action for all 25 price operators", () => {
    const all = [
      ...operators.level,
      ...operators.zone,
      ...operators.movement,
      ...operators.candle,
    ]
    expect(new Set(all).size).toBe(25)
    for (const operator of all) {
      const value = singleRule({
        operator,
        price: "2",
        lower: "1",
        upper: "3",
        change: "2",
      })
      expect(validRule(value)).toBe(true)
      render(
        <Conditions
          {...shared}
          value={value}
          onChange={vi.fn()}
          onPick={() => {}}
        />
      )
      const zone = /inside|outside|enters|exits/i.test(operator)
      const movement = ["up", "down", "moves"].includes(operator)
      expect(screen.queryAllByRole("textbox")).toHaveLength(
        zone ? 2 : operator === "closes" ? 0 : 1
      )
      expect(!!screen.queryByLabelText("Pick on chart")).toBe(
        !movement && operator !== "closes"
      )
      expect(!!screen.queryByLabelText("Timeframe")).toBe(
        /^(last|closes)/.test(operator)
      )
      expect(!!screen.queryByLabelText("Unit")).toBe(movement)
      expect(screen.queryByText("Add condition")).toBeNull()
      cleanup()
    }
  })
  it("preserves the picked price and event, enforces two levels and five leaves, collapses to simple", () => {
    render(<Example />)
    fireEvent.click(button("Add condition"))
    expect(screen.getByDisplayValue("96500")).toBeVisible()
    expect(screen.queryByLabelText("Negate C1")).toBeNull()
    fireEvent.click(button("Group"))
    expect(screen.getAllByText("Group")).toHaveLength(1)
    fireEvent.click(button(/Add condition ·/))
    fireEvent.click(button("Add condition"))
    expect(button("Group")).toBeDisabled()
    expect(button("Add condition")).toBeDisabled()
    fireEvent.click(button("Remove C5"))
    expect(button("Group")).toBeEnabled()
    fireEvent.click(button(/Remove Group/))
    fireEvent.click(button("Remove C2"))
    expect(screen.queryByText("Live condition preview")).toBeNull()
    expect(screen.getByDisplayValue("96500")).toBeVisible()
  })
  it("preserves independent negation, uses fixture evidence only for a matching draft", () => {
    render(<Example scenario="not" />)
    expect(screen.getByText("1/2 matched")).toBeVisible()
    expect(screen.getByText("True → False")).toBeVisible()
    fireEvent.click(button("Negate C1"))
    expect(button("Negate C1")).toHaveAttribute("aria-pressed", "false")
    expect(button("Negate Group")).toHaveAttribute("aria-pressed", "true")
    expect(screen.queryByText("1/2 matched")).toBeNull()
  })
  it("warns about identical conditions only in the same group", () => {
    render(<Example scenario="repeated" />)
    expect(screen.getByText(/Duplicate in this group/)).toBeVisible()
    fireEvent.click(button("Group"))
    fireEvent.change(screen.getByDisplayValue(""), {
      target: { value: "97000" },
    })
    expect(screen.getAllByText(/Duplicate in this group/)).toHaveLength(1)
  })
  it("rejects bad numbers and inverted bounds while keeping the value in place", () => {
    render(<Example />)
    fireEvent.change(screen.getByDisplayValue("96500"), {
      target: { value: "-1" },
    })
    expect(screen.getByDisplayValue("-1")).toHaveAttribute(
      "aria-invalid",
      "true"
    )
    expect(screen.getByRole("alert")).toHaveTextContent("greater than zero")
    expect(
      validRule(singleRule({ operator: "inside", lower: "2", upper: "2" }))
    ).toBe(false)
    const initial = levelRule("96500")
    const next = setPickedPrice(
      initial,
      { id: "first", field: "price" },
      "97000"
    )
    expect(conditionName(next, "BTC", "en")).toBe(
      "BTC · Greater than 97,000.00"
    )
    expect(leaves(initial)[0].price).toBe("96500")
  })
  it("rejects nested events and impossible rules but permits temporary data gaps", () => {
    const invalid: Rule = {
      ...fixtureRule("advanced"),
      children: [
        {
          logic: "OR",
          not: false,
          id: "group",
          children: [leaves(levelRule("1", "touch"))[0]],
        },
      ],
    }
    expect(validRule(invalid)).toBe(false)
    for (const scenario of [
      "always",
      "contradictory",
      "always-event",
      "event-skipped",
      "repeated",
      "not-unknown",
      "event-wait",
      "and-false",
      "or-true",
    ]) {
      const rule = fixtureRule(scenario),
        preview = fixturePreview(scenario, rule, "en")
      expect(isAdvanced(rule)).toBe(true)
      expect(validRule(rule, preview)).toBe(
        !["always", "contradictory"].includes(scenario)
      )
      if (["and-false", "or-true"].includes(scenario))
        expect(preview?.status).not.toBe("pending")
      if (scenario === "not-unknown")
        expect(preview?.groups.root.after).toBeNull()
    }
  })
})
