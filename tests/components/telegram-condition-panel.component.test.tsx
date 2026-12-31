// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest"
import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { ConditionPanel } from "@/app/[lang]/(main)/telegram/templates/editor/condition-panel"
import {
  aiSources,
  comparisonValues,
  conditionField,
  completeRule,
} from "@/app/[lang]/(main)/telegram/templates/editor/condition-model"
import type { Block } from "@/app/[lang]/(main)/telegram/templates/editor/composer-value"

const t = en.telegramCondition
const names = en.telegramCatalog.names
const price = {
  id: "price",
  type: "DATA",
  field: "V07",
  options: { unit: "ON" },
  onMissing: "HIDE_LINE",
}
const text = { id: "title", type: "TEXT", text: "Original", marks: ["BOLD"] }
const rule = { field: "V12", operator: "NOT_EQUALS", value: "BEARISH" }
const group = { id: "source", type: "GROUP", condition: rule, blocks: [price] }
const props = {
  dictionary: en,
  onSave: vi.fn(),
  onClose: vi.fn(),
  selected: [price],
  blocks: [price],
}
afterEach(cleanup)
async function choose(
  user: ReturnType<typeof userEvent.setup>,
  label: string,
  option: string
) {
  await user.click(screen.getByRole("combobox", { name: label }))
  await user.click(await screen.findByRole("option", { name: option }))
}

it("preserves a token's missing policy independently of a new group fallback", async () => {
  const user = userEvent.setup()
  render(
    <ConditionPanel {...props} selected={[{ ...price, condition: rule }]} />
  )
  await user.type(screen.getByRole("textbox", { name: t.otherwise }), "Else")
  await user.click(screen.getByText(t.advanced))
  await choose(user, t.missing, t.codes.TEXT)
  await user.type(screen.getByRole("textbox", { name: t.fallback }), "No trend")
  await user.click(screen.getByRole("button", { name: t.save }))
  expect(props.onSave).toHaveBeenCalledWith([
    expect.objectContaining({
      type: "GROUP",
      blocks: [price],
      condition: rule,
      onMissing: "TEXT",
      fallback: "No trend",
    }),
  ])
})

it("displays implicit starter fallbacks and retains a private source until explicitly changed", async () => {
  const user = userEvent.setup()
  const ai = {
    id: "overview",
    type: "AI",
    sources: ["quickView", "calendar"],
    condition: { field: "quickView", operator: "PRESENT" },
    fallback: "No overview",
  }
  render(<ConditionPanel {...props} selected={[ai]} blocks={[ai]} />)
  expect(screen.getByRole("combobox", { name: t.field })).toHaveTextContent(
    t.starterSource
  )
  expect(screen.getByRole("button", { name: t.branch })).toBeDisabled()
  await user.click(screen.getByText(t.advanced))
  expect(screen.getByRole("combobox", { name: t.missing })).toHaveTextContent(
    t.codes.TEXT
  )
  expect(screen.getByRole("textbox", { name: t.fallback })).toHaveValue(
    ai.fallback
  )
  await choose(user, t.field, names.V10)
  await user.type(
    screen.getByRole("textbox", { name: t.otherwise }),
    "Alternative"
  )
  await user.click(screen.getByRole("button", { name: t.save }))
  const { condition, ...token } = ai
  expect(props.onSave).toHaveBeenCalledWith([
    expect.objectContaining({
      blocks: [token],
      condition: { field: "V10", operator: condition.operator },
    }),
  ])
})

it.each(["V12", "V13"])(
  "never converts a direct daily %s check to an H4 group",
  async (field) => {
    const user = userEvent.setup()
    const daily = {
      id: "day",
      type: "DATA",
      field,
      options: { timeframe: "D1" },
      condition: {
        ...rule,
        field,
        value: field === "V12" ? "BEARISH" : "FLAT",
      },
    }
    render(<ConditionPanel {...props} selected={[daily]} />)
    expect(screen.getByRole("combobox", { name: t.field })).toHaveTextContent(
      "D1"
    )
    expect(screen.getByRole("button", { name: t.branch })).toBeDisabled()
    expect(screen.getByRole("textbox", { name: t.otherwise })).toBeDisabled()
    await user.click(screen.getByText(t.advanced))
    expect(screen.getByRole("combobox", { name: t.missing })).toHaveTextContent(
      t.codes.HIDE
    )
    await user.click(screen.getByRole("button", { name: t.save }))
    expect(props.onSave).toHaveBeenCalledWith([daily])
  }
)

it("keeps existing line and paragraph breaks in alternative text", async () => {
  const user = userEvent.setup()
  const multiline = { ...text, text: "First\nSecond\n\nLast" }
  render(
    <ConditionPanel
      {...props}
      selected={[{ ...group, otherwise: [multiline] }]}
    />
  )
  await user.type(screen.getByRole("textbox", { name: t.otherwise }), "!")
  await user.click(screen.getByRole("button", { name: t.save }))
  expect(props.onSave).toHaveBeenCalledWith([
    { ...group, otherwise: [{ ...multiline, text: multiline.text + "!" }] },
  ])
})

it("limits comparisons to the source vocabulary and normalizes starter aliases", () => {
  expect(conditionField("asset.symbol")).toBe("V01")
  expect(conditionField("analysisTime")).toBe("V05")
  expect(conditionField("price.requestedPrice")).toBe("V07")
  expect(conditionField("reactionZones.support")).toBe("V17")
  expect(comparisonValues("V03")).toEqual([
    "COMMODITY",
    "CRYPTO",
    "EQUITY",
    "ETF",
    "FX",
    "INDEX",
  ])
  expect(comparisonValues("V22")).toEqual(["HIGH", "MEDIUM"])
  expect(completeRule({ ...rule, field: "V01", value: "EUR/USD" })).toBe(true)
  expect(completeRule(rule)).toBe(true)
  expect(completeRule({ ...rule, value: "Giảm" })).toBe(false)
  expect(completeRule({ ...rule, value: "" })).toBe(false)
  for (const field of ["V07", "V17", "V25", "V26", "custom-AI"]) {
    expect(comparisonValues(field)).toBeNull()
    expect(completeRule({ ...rule, field })).toBe(false)
    expect(completeRule({ field, operator: "ABSENT" })).toBe(true)
  }
})

it("offers only presence checks for price", async () => {
  const user = userEvent.setup()
  render(<ConditionPanel {...props} selected={[text, price]} scope="line" />)
  expect(screen.getByText(t.line)).toBeVisible()
  await choose(user, t.field, names.V07)
  await user.click(screen.getByRole("combobox", { name: t.operator }))
  expect(screen.queryByRole("option", { name: t.codes.NOT_EQUALS })).toBeNull()
  await user.keyboard("{Escape}")
  expect(props.onSave).not.toHaveBeenCalled()
})

it("preserves an unfinished comparison on the selected range", async () => {
  const user = userEvent.setup()
  render(<ConditionPanel {...props} selected={[text, price]} scope="line" />)
  await choose(user, t.field, names.V10)
  await choose(user, t.operator, t.codes.EQUALS)
  expect(screen.getByText(t.incomplete)).toBeVisible()
  await user.click(screen.getByRole("button", { name: t.save }))
  expect(props.onSave).toHaveBeenCalledWith([
    {
      id: expect.any(String),
      type: "GROUP",
      blocks: [text, price],
      condition: { field: "V10", operator: "EQUALS" },
    },
  ])
})

it("uses structured codes, removes comparison values on presence checks and allows adding or removing branches", async () => {
  const user = userEvent.setup()
  render(<ConditionPanel {...props} selected={[group]} />)
  expect(screen.getByRole("combobox", { name: t.value })).toHaveTextContent(
    t.codes.BEARISH
  )
  await choose(user, t.operator, t.codes.PRESENT)
  await user.click(screen.getByRole("button", { name: t.branch }))
  expect(screen.getByRole("group", { name: t.branch + " 1" })).toBeVisible()
  await user.click(screen.getByRole("button", { name: t.remove }))
  await user.click(screen.getByRole("button", { name: t.save }))
  expect(props.onSave).toHaveBeenCalledWith([
    { ...group, condition: { field: "V12", operator: "PRESENT" } },
  ])
})

it("orders alternatives independently from Otherwise and missing data without rebuilding nested content", async () => {
  const user = userEvent.setup()
  const a = {
    condition: { field: "V10", operator: "EQUALS", value: "SELL" },
    blocks: [text],
  }
  const b = { condition: { field: "V07", operator: "ABSENT" }, blocks: [price] }
  render(
    <ConditionPanel {...props} selected={[{ ...group, branches: [a, b] }]} />
  )
  const branch = screen.getByRole("group", { name: t.branch + " 2" })
  await user.click(within(branch).getByRole("button", { name: t.up }))
  await user.type(screen.getByRole("textbox", { name: t.otherwise }), "Other")
  await user.click(screen.getByText(t.advanced))
  await choose(user, t.missing, t.codes.TEXT)
  await user.type(screen.getByRole("textbox", { name: t.fallback }), "Missing")
  await user.click(screen.getByRole("button", { name: t.save }))
  expect(props.onSave).toHaveBeenCalledWith([
    {
      ...group,
      branches: [b, a],
      otherwise: [{ type: "TEXT", id: expect.any(String), text: "Other" }],
      onMissing: "TEXT",
      fallback: "Missing",
    },
  ])
})

it("updates missing handling on one token, strips the old fallback and keeps its condition", async () => {
  const user = userEvent.setup()
  const existing = {
    ...price,
    condition: rule,
    onMissing: "TEXT",
    fallback: "stale",
  }
  render(<ConditionPanel {...props} selected={[existing]} missingOnly />)
  await choose(user, t.missing, t.codes.HIDE_PARAGRAPH)
  expect(screen.getByText(t.hideParagraph)).toBeVisible()
  await user.click(screen.getByRole("button", { name: t.saveMissing }))
  expect(props.onSave).toHaveBeenCalledWith([
    { ...price, condition: rule, onMissing: "HIDE_PARAGRAPH" },
  ])
})

it("finds specific AI content once even inside branches and keeps read-only controls locked", () => {
  const ai = { id: "intro", type: "AI", contentId: "a", name: "Intro" }
  const blocks: Block[] = [
    {
      ...group,
      branches: [{ condition: rule, blocks: [ai] }],
      otherwise: [{ id: "position", type: "AI", contentId: "a" }],
    },
  ]
  expect(aiSources(blocks).get("a")).toEqual(ai)
  render(<ConditionPanel {...props} blocks={blocks} disabled />)
  expect(screen.getByRole("button", { name: t.save })).toBeDisabled()
  expect(screen.getByRole("combobox", { name: t.field })).toBeDisabled()
})
