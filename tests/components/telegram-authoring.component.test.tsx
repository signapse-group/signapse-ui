// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { en } from "@/app/lib/i18n/dictionaries/en"
import type { Block } from "@/app/[lang]/(main)/telegram/templates/editor/composer-value"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { TemplateAuthoring } from "@/app/[lang]/(main)/telegram/templates/editor/template-authoring"

const t = en.telegramCondition
const leading = { type: "TEXT", id: "a", text: "First\nPrice " }
const tag = { type: "DATA", id: "b", field: "V07" }
const trailing = { type: "TEXT", id: "c", text: "\nLast" }
const initial: Block[] = [leading, tag, trailing]
const save = vi.fn()
const style = vi.fn()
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
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
  HTMLElement.prototype.scrollIntoView = vi.fn()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  HTMLElement.prototype.scrollIntoView = scroll
})
function view(blocks = initial) {
  return (
    <LocalizationProvider locale="en" dictionary={en}>
      <TemplateAuthoring
        value={{ name: "Example", language: "en", blocks }}
        variables={[]}
        onChange={save}
        style=""
        onStyle={style}
        languages={[]}
        readOnly={false}
        saveStatus="Saved"
        unsaved={false}
        scheduleCount={0}
        onBack={vi.fn()}
        apply={{ draftKey: "1", saved: true }}
        preview={{ body: null }}
      />
    </LocalizationProvider>
  )
}
async function start() {
  const user = userEvent.setup()
  const result = render(view())
  await user.click(
    screen.getByRole("button", { name: en.telegramCatalog.names.V07 })
  )
  await user.click(
    await screen.findByRole("button", { name: en.telegramEditor.properties })
  )
  await user.click(
    await screen.findByRole("button", {
      name: en.telegramCatalog.condition + " · " + en.telegramScope.line,
    })
  )
  return { user, ...result }
}
it("allows a draft condition on one explicit line without swallowing the adjacent text", async () => {
  const { user } = await start()
  expect(screen.getByText(t.line)).toBeVisible()
  await user.click(screen.getByRole("button", { name: t.save }))
  expect(save).toHaveBeenCalledWith({
    blocks: [
      { ...leading, text: "First\n" },
      expect.objectContaining({
        type: "GROUP",
        blocks: [expect.objectContaining({ text: "Price " }), tag],
      }),
      trailing,
    ],
  })
})
it("changes the nested token policy without removing the surrounding branches", async () => {
  const user = userEvent.setup()
  const group = {
    id: "g",
    type: "GROUP",
    condition: { field: "V10", operator: "PRESENT" },
    blocks: [tag],
    otherwise: [trailing],
  }
  render(view([group]))
  await user.click(
    screen.getByRole("button", { name: en.telegramCatalog.names.V07 })
  )
  await user.click(await screen.findByRole("button", { name: t.missingTitle }))
  await user.click(screen.getByRole("combobox", { name: t.missing }))
  await user.click(
    await screen.findByRole("option", { name: t.codes.HIDE_LINE })
  )
  await user.click(screen.getByRole("button", { name: t.saveMissing }))
  expect(save).toHaveBeenCalledWith({
    blocks: [{ ...group, blocks: [{ ...tag, onMissing: "HIDE_LINE" }] }],
  })
})
it("rejects a stale replacement after an external draft change", async () => {
  const { rerender } = await start()
  rerender(view([{ ...leading, text: "New" }, tag, trailing]))
  expect(screen.getByText(en.telegramScope.stale)).toBeVisible()
  expect(screen.getByRole("button", { name: t.save })).toBeDisabled()
  expect(save).not.toHaveBeenCalled()
})
