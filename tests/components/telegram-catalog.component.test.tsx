// @vitest-environment jsdom
import { useState } from "react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { telegramCatalogEn } from "@/app/lib/i18n/dictionaries/telegram-catalog"
import { InsertMenu } from "@/app/[lang]/(main)/telegram/templates/editor/insert-menu"
import { VariableOptions } from "@/app/[lang]/(main)/telegram/templates/editor/variable-options"
import {
  isAiVariable,
  matchesVariable,
  variableIds,
} from "@/app/[lang]/(main)/telegram/templates/editor/catalog"

const dictionary = { telegramCatalog: telegramCatalogEn }
const t = dictionary.telegramCatalog
const scroll = HTMLElement.prototype.scrollIntoView
beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  HTMLElement.prototype.scrollIntoView = vi.fn()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  HTMLElement.prototype.scrollIntoView = scroll
})

it("indexes 30 bilingual names, IDs, accents and aliases", () => {
  expect(variableIds).toHaveLength(30)
  expect(variableIds.filter(isAiVariable)).toEqual([
    "V26",
    "V27",
    "V28",
    "V29",
    "V30",
  ])
  expect(matchesVariable("V07", "GIA HIEN TAI")).toBe(true)
  expect(matchesVariable("V27", "dong luc")).toBe(true)
  expect(matchesVariable("V29", "luot song")).toBe(true)
  expect(matchesVariable("V01", "ticker")).toBe(true)
  expect(matchesVariable("V25", "scenario")).toBe(true)
  expect(matchesVariable("V10", "mua")).toBe(true)
  for (const id of variableIds)
    expect(matchesVariable(id, t.names[id])).toBe(true)
})

it("opens the shared picker, prioritizes eight items and inserts from the keyboard", async () => {
  const user = userEvent.setup()
  const insert = vi.fn()
  function Menu() {
    const [open, setOpen] = useState(false)
    return (
      <InsertMenu
        open={open}
        onOpenChange={setOpen}
        onInsert={insert}
        dictionary={dictionary}
      />
    )
  }
  render(<Menu />)
  const trigger = screen.getByRole("button", { name: t.insert })
  await user.click(trigger)
  const input = await screen.findByRole("combobox")
  await waitFor(() => expect(input).toHaveFocus())
  const items = screen.getAllByRole("option")
  expect(items).toHaveLength(30)
  expect(items.slice(0, 8).map((item) => item.textContent)).toEqual([
    "Asset symbol",
    "Current price",
    "Market stance",
    "Market overview",
    "Technical analysis",
    "Support zones",
    "Resistance zones",
    "Risks and watch points",
  ])
  await user.keyboard("ho tro")
  await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(1))
  await user.keyboard("{Enter}")
  expect(insert).toHaveBeenCalledWith("V17")
  await waitFor(() => expect(trigger).toHaveFocus())
})

it("keeps out-of-scope controls conditional and supports dismissal and callbacks", async () => {
  const user = userEvent.setup()
  const action = vi.fn()
  const close = vi.fn()
  render(
    <InsertMenu
      open
      onOpenChange={close}
      onInsert={vi.fn()}
      dictionary={dictionary}
      onCondition={action}
    />
  )
  await user.click(await screen.findByRole("button", { name: t.condition }))
  expect(action).toHaveBeenCalledOnce()
  expect(close).toHaveBeenCalledWith(false)
  expect(screen.queryByText(t.ai)).toBeNull()
})

it("updates only the selected occurrence and resets known options without deleting other settings", async () => {
  const user = userEvent.setup()
  const options = [
    {
      key: "style",
      label: "Style",
      defaultValue: "usual",
      choices: [
        { value: "usual", label: "Standard" },
        { value: "short", label: "Compact" },
      ],
    },
  ]
  const first = { other: "keep" }
  const change = vi.fn()
  const props = {
    dictionary,
    id: "V01" as const,
    options,
    value: first,
    onChange: change,
  }
  const { rerender } = render(<VariableOptions {...props} />)
  expect(screen.getByRole("combobox")).toHaveTextContent("Standard")
  await user.click(screen.getByRole("combobox"))
  await user.click(await screen.findByRole("option", { name: "Compact" }))
  expect(change).toHaveBeenCalledWith({ style: "short", other: "keep" })
  expect(first).toEqual({ other: "keep" })
  rerender(
    <VariableOptions {...props} value={{ style: "short", other: "keep" }} />
  )
  await user.click(screen.getByRole("button", { name: t.reset }))
  expect(change).toHaveBeenLastCalledWith(first)
  rerender(<VariableOptions {...props} disabled />)
  expect(screen.getByRole("combobox")).toBeDisabled()
})
