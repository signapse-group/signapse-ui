// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react"
import { createPlateEditor } from "platejs/react"
import { simulateTemplate } from "@/app/[lang]/(main)/telegram/templates/editor/simulate"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { en } from "@/app/lib/i18n/dictionaries/en"
import {
  TemplateComposer,
  ComposerTokenPlugin,
  insertToken,
  opensCatalog,
  variableFor,
} from "@/app/[lang]/(main)/telegram/templates/editor/composer"
import {
  fromValue,
  toValue,
  token,
  type Block,
} from "@/app/[lang]/(main)/telegram/templates/editor/composer-value"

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
const text = {
  id: "a",
  type: "TEXT",
  text: "Hello world",
  marks: ["BOLD", "FUTURE"],
  condition: { field: "V01" },
}
const data = { id: "b", type: "DATA", field: "V07", options: { unit: "ON" } }
const ai = {
  id: "c",
  type: "AI",
  field: "V26",
  contentId: "reuse",
  sources: ["S01"],
}
const opaque = { id: "e", type: "NEW", branches: [{ blocks: [data] }] }
function editorFor(blocks: Block[]) {
  return createPlateEditor({
    plugins: [ComposerTokenPlugin],
    value: toValue(blocks),
  })
}
it("stores a space between consecutive price and overview tokens", () => {
  const editor = editorFor([])
  editor.tf.select(editor.api.end([])!)
  insertToken(editor, data)
  insertToken(editor, ai)
  const draft = fromValue(editor.children, new Map())
  expect(draft).toEqual([
    data,
    expect.objectContaining({ type: "TEXT", text: " " }),
    ai,
  ])
  const result = simulateTemplate(draft, {
    data: { V07: { state: "AVAILABLE", text: "3600.32" } },
    ai: { reuse: { state: "AVAILABLE", text: "Thị trường…" } },
    defaults: { MISSING: "-", NO_EVENT: "-", NO_SIGNAL: "-" },
  })
  expect(result.decision).toBe("PUBLISH")
  expect(result.segments.map((s) => s.text).join("")).toBe(
    "3600.32 Thị trường…"
  )
})

it.each(["/", "%", "  ", "\n"])(
  "preserves authored %j between cards",
  (separator) => {
    const middle = { ...text, text: separator }
    const editor = editorFor([data, middle])
    editor.tf.select(editor.api.end([])!)
    insertToken(editor, ai)
    expect(fromValue(editor.children, new Map())).toEqual([data, middle, ai])
  }
)

it("separates both sides of a new card without rewriting older pairs", () => {
  const editor = editorFor([data, ai, { ...data, id: "d" }])
  editor.tf.select({ path: [0, 4], offset: 0 })
  const added = { ...ai, id: "f" }
  insertToken(editor, added)
  const space = expect.objectContaining({ type: "TEXT", text: " " })
  expect(fromValue(editor.children, new Map())).toEqual([
    data,
    ai,
    space,
    added,
    space,
    { ...data, id: "d" },
  ])
})

it("preserves opaque runs, marks and references while splitting and inserting at the caret", () => {
  const ids = new Map<string, string>()
  const editor = editorFor([text, ai, opaque, null])
  expect(fromValue(editor.children, ids)).toEqual([text, ai, opaque, null])
  editor.tf.select({ path: [0, 0], offset: 5 })
  editor.tf.insertNodes(token(data), { select: true })
  editor.tf.move()
  const result = fromValue(editor.children, ids)
  expect(result).toEqual([
    { ...text, text: "Hello" },
    data,
    { ...text, text: " world", id: expect.any(String) },
    ai,
    opaque,
    null,
  ])
  expect(result[2]).not.toMatchObject({ id: "a" })
  editor.tf.insertText("!")
  expect(fromValue(editor.children, ids)[2]).toEqual({
    ...text,
    text: "! world",
    id: expect.any(String),
  })
})
it("keeps split identifiers unique after the parent replaces the document", () => {
  const ids = new Map<string, string>()
  const first = editorFor([text])
  first.tf.select({ path: [0, 0], offset: 5 })
  first.tf.insertNodes(token(data))
  const saved = fromValue(first.children, ids)
  const second = editorFor(saved)
  second.tf.select({ path: [0, 0], offset: 2 })
  second.tf.insertNodes(token(ai))
  const next = fromValue(second.children, ids)
  expect(next.at(-1)).toEqual(saved.at(-1))
  expect(
    new Set(
      next.map((node) =>
        node && typeof node === "object" && !Array.isArray(node)
          ? node.id
          : null
      )
    ).size
  ).toBe(5)
  expect(fromValue(second.children, ids)).toEqual(next)
})
it.each([
  ["XAU", false],
  ["https:", false],
  ["https:/", false],
  ["Price ", true],
  ["\n", true],
  ["", true],
] as const)("decides slash insertion after %s", (prefix, expected) => {
  const editor = editorFor([{ ...text, text: prefix }])
  editor.tf.select({ path: [0, 0], offset: prefix.length })
  expect(opensCatalog(editor)).toBe(expected)
})

it("maps numbered, bullet and URL metadata to TemplateBlock without erasing unknown marks", () => {
  const linked = { ...text, url: "https://example.com/vi", format: "NUMBERED" }
  const editor = editorFor([linked])
  expect(editor.children[0].children[0]).toMatchObject({
    link: linked.url,
    numbered: true,
  })
  expect(fromValue(editor.children, new Map())).toEqual([linked])
  editor.tf.select({
    anchor: { path: [0, 0], offset: 0 },
    focus: { path: [0, 0], offset: text.text.length },
  })
  editor.tf.toggleMark("list", { remove: "numbered" })
  editor.tf.addMarks({ link: "https://example.com/en" })
  expect(fromValue(editor.children, new Map())).toEqual([
    {
      ...text,
      marks: [...text.marks, "BULLET"],
      url: "https://example.com/en",
    },
  ])
  editor.tf.removeMarks("link")
  expect(fromValue(editor.children, new Map())).toEqual([
    { ...text, marks: [...text.marks, "BULLET"] },
  ])
})

it.each([
  ["asset.symbol", "V01"],
  ["analysisTime", "V05"],
  ["price.requestedPrice", "V07"],
  ["reactionZones.support", "V17"],
])("resolves %s for display without changing the source", (field, id) => {
  expect(variableFor(field)).toBe(id)
  const node = { ...data, field }
  expect(fromValue(editorFor([node]).children, new Map())).toEqual([node])
})

it("keeps independent marks when formatting a range", () => {
  const editor = editorFor([text])
  editor.tf.select({
    anchor: { path: [0, 0], offset: 0 },
    focus: { path: [0, 0], offset: 5 },
  })
  editor.tf.toggleMark("italic")
  const result = fromValue(editor.children, new Map())
  expect(result[0]).toEqual({
    ...text,
    text: "Hello",
    marks: [...text.marks, "ITALIC"],
  })
  expect(result[1]).toMatchObject({ text: " world", marks: text.marks })
})
function setup(readOnly = false, price: Block = data) {
  const onChange = vi.fn(),
    onInspect = vi.fn()
  render(
    <LocalizationProvider locale="en" dictionary={en}>
      <TemplateComposer
        blocks={[text, price, ai]}
        readOnly={readOnly}
        options={{
          V07: [
            {
              key: "unit",
              label: "Unit",
              choices: [
                { label: "Off", value: "OFF" },
                { label: "On", value: "ON" },
              ],
              defaultValue: "OFF",
            },
            {
              key: "grouping",
              label: "Grouping",
              choices: [
                { label: "Off", value: "OFF" },
                { label: "On", value: "ON" },
              ],
              defaultValue: "OFF",
            },
          ],
        }}
        onChange={onChange}
        onInspect={onInspect}
      />
    </LocalizationProvider>
  )
  return { onChange, onInspect }
}
it("opens the same catalog on slash and distinguishes the AI inspector", async () => {
  const { onChange, onInspect } = setup()
  expect(screen.getByText("Hello world").closest(".font-bold")).not.toBeNull()
  const aiButton = screen.getByRole("button", { name: "Market overview" })
  expect(aiButton).toHaveAttribute("data-editor-index", "2")
  fireEvent.click(aiButton)
  expect(onInspect).toHaveBeenCalledWith(2)
  const body = screen.getByRole("textbox")
  fireEvent.keyDown(body, { key: "/" })
  expect(await screen.findByRole("combobox")).toBeVisible()
  fireEvent.click(screen.getByRole("option", { name: "Asset symbol" }))
  await waitFor(() => expect(onChange).toHaveBeenCalled())
  expect(onChange.mock.calls.at(-1)?.[0]).toEqual([
    text,
    data,
    ai,
    expect.objectContaining({ type: "TEXT", text: " " }),
    expect.objectContaining({ type: "DATA", field: "V01" }),
  ])
})
it("resets only the selected token's local formatting", async () => {
  const { onChange } = setup()
  fireEvent.click(screen.getByRole("button", { name: "Current price" }))
  fireEvent.click(
    await screen.findByRole("button", { name: en.telegramCatalog.reset })
  )
  await waitFor(() => expect(onChange).toHaveBeenCalled())
  expect(onChange.mock.calls.at(-1)?.[0]).toEqual([
    text,
    { id: "b", type: "DATA", field: "V07" },
    ai,
  ])
})
it("keeps unreadable format metadata when another option is reset", async () => {
  const grouping = { legacy: true }
  const { onChange } = setup(false, {
    ...data,
    options: { unit: "ON", grouping },
  })
  fireEvent.click(screen.getByRole("button", { name: "Current price" }))
  fireEvent.click(
    await screen.findByRole("button", { name: en.telegramCatalog.reset })
  )
  await waitFor(() => expect(onChange).toHaveBeenCalled())
  expect(onChange.mock.calls.at(-1)?.[0]).toEqual([
    text,
    { ...data, options: { grouping } },
    ai,
  ])
})

it("does not expose write actions in read-only mode", () => {
  const { onChange } = setup(true)
  expect(screen.getByRole("button", { name: "Insert content" })).toBeDisabled()
  expect(screen.getByRole("button", { name: "Bold" })).toBeDisabled()
  expect(onChange).not.toHaveBeenCalled()
})
