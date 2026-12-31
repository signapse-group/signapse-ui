// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { afterEach, beforeEach, it, expect, vi } from "vitest"
import { ScheduleEditorJourney } from "@/app/[lang]/(main)/telegram/templates/editor/schedule-journey"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { en } from "@/app/lib/i18n/dictionaries/en"

beforeEach(() => {
  vi.stubGlobal("PointerEvent", MouseEvent)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
const submit = vi.fn()
const selected = vi.fn()
const t = en.telegramEditor
function Harness({
  formKey = "owner-workspace-create",
  canCreate = true,
  canUpdate = true,
}: {
  formKey?: string
  canCreate?: boolean
  canUpdate?: boolean
}) {
  const [template, setTemplate] = useState(8)
  return (
    <LocalizationProvider locale="en" dictionary={en}>
      <ScheduleEditorJourney
        formKey={formKey}
        canCreate={canCreate}
        canUpdate={canUpdate}
        selectApplied={(id) => {
          selected(id)
          setTemplate(id)
        }}
        renderForm={({ suspended, openEditor }) => (
          <form
            hidden={suspended}
            onSubmit={(event) => {
              event.preventDefault()
              submit()
            }}
          >
            <input aria-label="Name" />
            <input aria-label="Asset" defaultValue="EUR/USD" />
            <input aria-label="Destination" defaultValue="Research" />
            <input aria-label="Zone" defaultValue="Asia/Bangkok" />
            <input aria-label="Time" defaultValue="09:30" />
            <input aria-label="Time 2" defaultValue="17:00" />
            <input aria-label="Language" defaultValue="vi" />
            <output>{template}</output>
            <button type="button" onClick={() => openEditor(null)}>
              New
            </button>
            <button
              type="button"
              onClick={() => openEditor({ templateId: template, shared: true })}
            >
              Shared
            </button>
            <button
              type="button"
              onClick={() =>
                openEditor({ templateId: template, shared: false })
              }
            >
              Edit
            </button>
          </form>
        )}
        renderEditor={({ source, onApplied, onBack, onOpenCopy }) => (
          <section>
            <h1>{source.kind}</h1>
            <button onClick={onBack}>Return</button>
            <button
              onClick={() => {
                onApplied(source.kind === "original" ? source.templateId : 17)
                onApplied(32)
              }}
            >
              Applied
            </button>
            <button
              onClick={() => {
                onOpenCopy?.(35)
                onApplied(8)
              }}
            >
              Open copy
            </button>
          </section>
        )}
      />
    </LocalizationProvider>
  )
}
it.each(["new", "update"])(
  "preserves %s form values, restores the prior choice on cancel and never submits",
  async (key) => {
    const user = userEvent.setup()
    render(<Harness formKey={key} />)
    await user.type(screen.getByLabelText("Name"), "Lịch sáng")
    await user.click(screen.getByText("Shared"))
    expect(screen.getByRole("radio", { name: t.copy })).toBeChecked()
    await user.click(screen.getByText(t.continue))
    expect(screen.getByRole("heading")).toHaveTextContent("copy")
    await user.click(screen.getByText("Return"))
    expect(screen.getByRole("status")).toHaveTextContent("8")
    expect(selected).not.toHaveBeenCalled()
    await user.click(screen.getByText("New"))
    await user.click(screen.getByText("Applied"))
    expect(screen.getByRole("status")).toHaveTextContent("17")
    expect(selected).toHaveBeenCalledOnce()
    expect(
      screen
        .getAllByRole("textbox")
        .map((element) => (element as HTMLInputElement).value)
    ).toEqual([
      "Lịch sáng",
      "EUR/USD",
      "Research",
      "Asia/Bangkok",
      "09:30",
      "17:00",
      "vi",
    ])
    expect(submit).not.toHaveBeenCalled()
  }
)
it("requires an explicit original choice for a shared source and supports cancellation", async () => {
  const user = userEvent.setup()
  render(<Harness />)
  await user.click(screen.getByText("Shared"))
  await user.click(screen.getByText(t.cancel))
  expect(screen.getByRole("status")).toHaveTextContent("8")
  await user.click(screen.getByText("Shared"))
  await user.click(screen.getByRole("radio", { name: t.original }))
  await user.click(screen.getByText(t.continue))
  expect(screen.getByRole("heading")).toHaveTextContent("original")
  await user.click(screen.getByText("Applied"))
  expect(selected).toHaveBeenCalledWith(8)
  expect(submit).not.toHaveBeenCalled()
})
it("does not offer a copy without create access or an original without edit access", async () => {
  const user = userEvent.setup()
  const { rerender } = render(<Harness canCreate={false} />)
  await user.click(screen.getByText("New"))
  expect(screen.queryByRole("heading")).toBeNull()
  await user.click(screen.getByText("Shared"))
  expect(screen.queryByRole("radio", { name: t.copy })).toBeNull()
  await user.click(screen.getByText(t.cancel))
  rerender(<Harness canUpdate={false} />)
  await user.click(screen.getByText("Shared"))
  expect(screen.queryByRole("radio", { name: t.original })).toBeNull()
  expect(screen.getByRole("radio", { name: t.copy })).toBeChecked()
})
it("only selects a separately opened copy after its own successful confirmation", async () => {
  const user = userEvent.setup()
  render(<Harness />)
  await user.click(screen.getByText("Edit"))
  await user.click(screen.getByText("Open copy"))
  expect(selected).not.toHaveBeenCalled()
  await user.click(screen.getByText("Applied"))
  expect(selected).toHaveBeenCalledExactlyOnceWith(35)
  expect(submit).not.toHaveBeenCalled()
})

it("ignores completion from a form that no longer owns the editor", async () => {
  const user = userEvent.setup()
  let complete: ((id: number) => void) | undefined
  function view(key: string) {
    return (
      <LocalizationProvider locale="en" dictionary={en}>
        <ScheduleEditorJourney
          formKey={key}
          canCreate
          canUpdate
          selectApplied={selected}
          renderForm={({ openEditor }) => (
            <button onClick={() => openEditor(null)}>Open</button>
          )}
          renderEditor={({ onApplied }) => {
            complete = onApplied
            return null
          }}
        />
      </LocalizationProvider>
    )
  }
  const { rerender } = render(view("a"))
  await user.click(screen.getByText("Open"))
  expect(complete).toBeDefined()
  rerender(view("b"))
  complete?.(4)
  expect(selected).not.toHaveBeenCalled()
})
