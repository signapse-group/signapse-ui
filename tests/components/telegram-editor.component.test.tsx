// @vitest-environment jsdom
import { useState } from "react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import {
  TemplateEditor,
  type EditorValue,
  type TemplateEditorProps,
} from "@/app/[lang]/(main)/telegram/templates/editor/template-editor"

const t = en.telegramEditor
const save = vi.fn()
const leave = vi.fn()
const initial: EditorValue = {
  name: "Sáng ☀️",
  language: "en",
  blocks: [
    { type: "TEXT", id: "heading", text: "Chào buổi sáng" },
    {
      type: "DATA",
      id: "a",
      field: "V17",
      options: { range: "two", other: "future" },
      condition: { operator: "PRESENT" },
    },
    { type: "DATA", id: "b", field: "V17", options: { range: "two" } },
  ],
}
const languages = [
  { key: "en", label: "English" },
  { key: "ja", label: "日本語" },
]
const composer = {
  options: {
    V17: [
      {
        key: "range",
        label: "Zones",
        defaultValue: "all",
        choices: [
          { value: "all", label: "All" },
          { value: "two", label: "Two" },
        ],
      },
    ],
  },
}
const validate = vi.fn<NonNullable<TemplateEditorProps["apply"]["validate"]>>()
function Harness(props: Partial<TemplateEditorProps>) {
  const [value, setValue] = useState(initial)
  return (
    <LocalizationProvider locale="en" dictionary={en}>
      <TemplateEditor
        value={value}
        composer={composer}
        onChange={(patch) => {
          save(patch)
          setValue((prev) => ({ ...prev, ...patch }))
        }}
        languages={languages}
        readOnly={false}
        saveStatus="Saved"
        unsaved={false}
        scheduleCount={3}
        onBack={leave}
        apply={{ draftKey: "a-1", saved: true, validate }}
        preview={{ body: <p>Example</p>, length: 4001 }}
        {...props}
      />
    </LocalizationProvider>
  )
}
const scroll = HTMLElement.prototype.scrollIntoView
beforeEach(() => {
  vi.stubGlobal("PointerEvent", MouseEvent)
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    }
  )
  HTMLElement.prototype.scrollIntoView = vi.fn()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  HTMLElement.prototype.scrollIntoView = scroll
})
function wide() {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  )
}
it("does not warn on the first language choice for a blank template", async () => {
  const user = userEvent.setup()
  render(<Harness value={{ name: "", language: null, blocks: [] }} />)
  await user.click(screen.getByRole("combobox", { name: t.language }))
  await user.click(await screen.findByRole("option", { name: "English" }))
  expect(save).toHaveBeenLastCalledWith({ language: "en" })
  expect(screen.queryByText(t.reviewLanguage)).toBeNull()
})
it("keeps the actual composer mounted across narrow preview and warns when changing language", async () => {
  const user = userEvent.setup()
  render(<Harness />)
  const input = screen.getByRole("textbox", { name: t.name })
  await user.type(input, "!")
  expect(input).toHaveValue("Sáng ☀️!")
  const text = screen.getByText("Chào buổi sáng")
  expect(text).toBeVisible()
  await user.click(screen.getByRole("tab", { name: t.preview }))
  expect(screen.getByText("Example")).toBeVisible()
  expect(text).not.toBeVisible()
  await user.click(screen.getByRole("tab", { name: t.write }))
  expect(screen.getByText("Chào buổi sáng")).toBe(text)
  await user.click(screen.getByRole("combobox", { name: t.language }))
  await user.click(await screen.findByRole("option", { name: "日本語" }))
  expect(screen.getByText(t.reviewLanguage)).toBeVisible()
  expect(save).toHaveBeenLastCalledWith({ language: "ja" })
  expect(screen.getByText("Chào buổi sáng")).toBeVisible()
})
it("defaults to sending the chart, keeps previous-post settings separate and restores focus", async () => {
  const user = userEvent.setup()
  render(<Harness />)
  const trigger = screen.getByRole("button", { name: t.advanced })
  await user.click(trigger)
  const sheet = await screen.findByRole("dialog")
  const chart = within(sheet).getByRole("checkbox", { name: t.sendImage })
  const previous = within(sheet).getByRole("switch", { name: t.previous })
  expect(chart).toBeChecked()
  expect(previous).toBeChecked()
  expect(previous).toHaveAccessibleDescription(t.previousHelp)
  await user.click(chart)
  expect(save).toHaveBeenLastCalledWith({ includeChart: false })
  await user.tab()
  expect(previous).toHaveFocus()
  await user.keyboard(" ")
  expect(save).toHaveBeenLastCalledWith({ linkPrevious: false })
  expect(previous).not.toBeChecked()
  await user.click(previous)
  expect(save).toHaveBeenLastCalledWith({ linkPrevious: true })
  await user.click(within(sheet).getByText(t.done))
  await waitFor(() => expect(trigger).toHaveFocus())
})
it("replaces preview on wide layouts and resets a single occurrence without losing opaque configuration", async () => {
  wide()
  const user = userEvent.setup()
  render(<Harness />)
  expect(screen.getByText("Example")).toBeVisible()
  expect(screen.queryByRole("tab")).toBeNull()
  const positions = screen.getAllByRole("button", {
    name: en.telegramCatalog.names.V17,
  })
  await user.click(positions[0])
  expect(screen.getByText("Example")).not.toBeVisible()
  const panel = screen.getByRole("region", { name: t.properties })
  await user.click(within(panel).getByText(en.telegramCatalog.reset))
  expect(save).toHaveBeenLastCalledWith({
    blocks: [
      initial.blocks[0],
      {
        type: "DATA",
        id: "a",
        field: "V17",
        options: { other: "future" },
        condition: { operator: "PRESENT" },
      },
      initial.blocks[2],
    ],
  })
  await user.click(screen.getByText(t.done))
  expect(screen.getByText("Example")).toBeVisible()
})
it("guards dirty navigation and never validates unsaved or read-only edits", async () => {
  const user = userEvent.setup()
  vi.spyOn(window, "confirm").mockReturnValue(false)
  const { rerender } = render(<Harness unsaved />)
  await user.click(screen.getByRole("button", { name: t.back }))
  expect(window.confirm).toHaveBeenCalledWith(t.unsaved)
  expect(leave).not.toHaveBeenCalled()
  expect(
    screen.getByRole("button", { name: en.telegramApply.apply })
  ).toBeDisabled()
  rerender(<Harness readOnly />)
  expect(
    screen.getByRole("button", { name: en.telegramApply.apply })
  ).toBeDisabled()
  expect(screen.getByRole("textbox", { name: t.name })).toHaveAttribute(
    "readonly"
  )
  expect(validate).not.toHaveBeenCalled()
})
it("focuses the composer and marks the affected text without turning warnings into errors", async () => {
  const user = userEvent.setup()
  validate.mockResolvedValueOnce({
    kind: "invalid",
    issues: [
      {
        target: "block:0",
        message: "Fixed text is too long",
        severity: "error",
      },
      { target: "name", message: "Review name", severity: "warning" },
    ],
  })
  render(<Harness />)
  await user.click(screen.getByRole("button", { name: en.telegramApply.apply }))
  await user.click(
    await screen.findByRole("button", { name: "Fixed text is too long" })
  )
  const body = screen.getByRole("textbox", { name: en.telegramComposer.body })
  await waitFor(() => expect(body).toHaveFocus())
  expect(body).toHaveAccessibleDescription("Fixed text is too long")
  expect(
    screen.getByText("Chào buổi sáng").closest("[data-editor-text]")
  ).not.toBeNull()
  expect(screen.getByLabelText(t.name)).toHaveAttribute("aria-invalid", "false")
})

it("moves from validation summary to the name field and clears stale issues on change", async () => {
  const user = userEvent.setup()
  validate.mockResolvedValueOnce({
    kind: "invalid",
    issues: [{ target: "name", message: "Name taken", severity: "error" }],
  })
  render(<Harness />)
  await user.click(screen.getByRole("button", { name: en.telegramApply.apply }))
  await user.click(await screen.findByRole("button", { name: "Name taken" }))
  const name = screen.getByRole("textbox", { name: t.name })
  await waitFor(() => expect(name).toHaveFocus())
  expect(name).toHaveAttribute("aria-invalid", "true")
  await user.type(name, " updated")
  expect(screen.queryByText("Name taken")).toBeNull()
})
