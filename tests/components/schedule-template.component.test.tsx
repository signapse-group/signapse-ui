// @vitest-environment jsdom
import { useState } from "react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { act, cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { en } from "@/app/lib/i18n/dictionaries/en"
import {
  ScheduleTemplateJourney,
  type ScheduleTemplateJourneyProps,
} from "@/app/[lang]/(main)/telegram/schedule-template-fields"
import {
  scheduleTemplateSelection,
  type ScheduleTemplateContext,
} from "@/app/[lang]/(main)/telegram/schedule-template-model"

const t = en.telegramScheduleTemplate
const create = "telegram-market-analysis-schedule:create"
const update = "telegram-market-analysis-schedule:update"
const use = "telegram-template:use"
const permissions = [
  create,
  update,
  use,
  "telegram-template:read",
  "telegram-template:update",
  "telegram-template:create",
]
const gold = { id: 8, name: "Gold morning brief", language: "en" }
const other = { id: 12, name: "Other workspace", language: "vi" }
const catalog = {
  state: "ready" as const,
  accountId: 1,
  applied: [gold, other],
}
const context: ScheduleTemplateContext = {
  accountId: 1,
  catalog,
  permissions,
  schedule: {
    status: "ACTIVE",
    templateId: 8,
    templateName: gold.name,
    effectiveOutputLanguageIsoCode: "en",
  },
}
const submit = vi.fn(),
  refresh = vi.fn()
beforeEach(() => {
  vi.stubGlobal("PointerEvent", MouseEvent)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it("keeps default and unchanged selections distinct from explicit removal", () => {
  const fresh = { ...context, schedule: null }
  expect(scheduleTemplateSelection(fresh, null).intent.kind).toBe("unchanged")
  expect(
    scheduleTemplateSelection(
      { ...context, schedule: { status: "ACTIVE" } },
      null
    ).intent.kind
  ).toBe("unchanged")
  expect(scheduleTemplateSelection(context, 8).intent.kind).toBe("unchanged")
  expect(scheduleTemplateSelection(context, null).intent.kind).toBe("signapse")
  expect(scheduleTemplateSelection(context, 12).intent).toEqual({
    kind: "custom",
    id: 12,
  })
  expect(scheduleTemplateSelection(fresh, 8).intent).toEqual({
    kind: "custom",
    id: 8,
  })
})
it("rejects inactive schedules, mismatched permissions, foreign catalogs and drafts", () => {
  const draft = { ...gold, status: "DRAFT" }
  const foreign = { ...gold, ownerId: 77 }
  for (const scope of [
    { ...context, schedule: null, permissions: [update, use] },
    { ...context, permissions: [create, use] },
    { ...context, schedule: { status: "DISABLED" as const } },
    { ...context, schedule: null, catalog: { ...catalog, accountId: 2 } },
    { ...context, schedule: null, catalog: { ...catalog, applied: [draft] } },
    { ...context, schedule: null, catalog: { ...catalog, applied: [foreign] } },
    {
      ...context,
      schedule: null,
      catalog: { ...catalog, applied: [gold, gold] },
    },
  ]) {
    const result = scheduleTemplateSelection(scope, 8)
    expect(result.intent.kind).toBe("blocked")
    expect(result.choices).toEqual([])
  }
  expect(scheduleTemplateSelection(context, 999).intent.kind).toBe("blocked")
})

function Harness({
  scope = context,
  initial = 8,
  editor,
}: {
  scope?: ScheduleTemplateContext
  initial?: number | null
  editor?: ScheduleTemplateJourneyProps["renderEditor"]
}) {
  const [id, setId] = useState(initial)
  const [language, setLanguage] = useState("fr")
  return (
    <LocalizationProvider locale="en" dictionary={en}>
      <ScheduleTemplateJourney
        context={scope}
        instanceKey="schedule-55"
        workspaceId={42}
        value={id}
        onChange={setId}
        languages={[{ isoCode: "en", name: "English" }]}
        languageField={
          <input
            aria-label="Schedule language"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          />
        }
        shared={() => true}
        onRefreshApplied={refresh}
        renderForm={({ suspended, fields, selection }) => (
          <form
            hidden={suspended}
            onSubmit={(event) => {
              event.preventDefault()
              submit()
            }}
          >
            <input aria-label="Name" />
            <input aria-label="Destination" />
            <input aria-label="Asset" />
            <input aria-label="Timezone" />
            <input aria-label="First" defaultValue="08:00" />
            <input aria-label="Second" defaultValue="15:00" />
            {fields}
            <button
              type="submit"
              disabled={selection.intent.kind === "blocked"}
            >
              Save
            </button>
          </form>
        )}
        renderEditor={
          editor ??
          (({ source, onBack, onApplied, canApply }) => (
            <section>
              <h1>{source.kind}</h1>
              <button onClick={() => onBack(false)}>Cancel</button>
              <button disabled={!canApply} onClick={() => onApplied(12)}>
                Apply
              </button>
            </section>
          ))
        }
      />
    </LocalizationProvider>
  )
}
async function choose(label: string) {
  const user = userEvent.setup()
  await user.click(screen.getByRole("combobox", { name: t.label }))
  await user.click(await screen.findByRole("option", { name: label }))
}
it("allows use-only selection across workspaces and restores the schedule language", async () => {
  render(
    <Harness
      scope={{ ...context, permissions: [create, use], schedule: null }}
      initial={null}
    />
  )
  expect(screen.queryByText(t.create)).toBeNull()
  await choose(other.name)
  expect(screen.getByRole("status")).toHaveTextContent(
    "Vietnamese from template · All send times"
  )
  expect(screen.queryByLabelText("Schedule language")).toBeNull()
  expect(screen.queryByText(t.edit)).toBeNull()
  await choose(t.signapse)
  expect(screen.getByLabelText("Schedule language")).toHaveValue("fr")
  expect(submit).not.toHaveBeenCalled()
})
it("keeps a revoked selection private until the user chooses Signapse", async () => {
  render(<Harness scope={{ ...context, permissions: [update] }} />)
  expect(screen.getByRole("alert")).toHaveTextContent(t.lostAccess)
  expect(screen.queryByText(gold.name)).toBeNull()
  expect(screen.queryByLabelText("Schedule language")).toBeNull()
  await choose(t.signapse)
  expect(screen.getByLabelText("Schedule language")).toHaveValue("fr")
  expect(submit).not.toHaveBeenCalled()
})
it("restores scheduled values and selects only after an explicit successful Apply", async () => {
  const user = userEvent.setup()
  render(<Harness />)
  await user.type(screen.getByLabelText("Name"), "Morning brief")
  await user.type(screen.getByLabelText("Destination"), "Desk")
  await user.type(screen.getByLabelText("Asset"), "XAU")
  await user.type(screen.getByLabelText("Timezone"), "UTC")
  await user.click(screen.getByText(t.edit))
  expect(
    screen.getByRole("radio", { name: en.telegramEditor.copy })
  ).toBeChecked()
  await user.click(screen.getByText(en.telegramEditor.continue))
  expect(screen.getByRole("heading")).toHaveTextContent("copy")
  await user.click(screen.getByText("Cancel"))
  expect(screen.getByRole("combobox")).toHaveTextContent(gold.name)
  expect(screen.getByRole("status")).toHaveTextContent("English from template")
  await user.click(screen.getByText(t.create))
  await user.click(screen.getByText(t.confirmCreate))
  await user.click(screen.getByText("Apply"))
  expect(screen.getByRole("combobox")).toHaveTextContent(other.name)
  expect(screen.getByLabelText("Name")).toHaveValue("Morning brief")
  expect(screen.getByLabelText("Destination")).toHaveValue("Desk")
  expect(screen.getByLabelText("Asset")).toHaveValue("XAU")
  expect(screen.getByLabelText("Timezone")).toHaveValue("UTC")
  expect(screen.getByLabelText("First")).toHaveValue("08:00")
  expect(screen.getByLabelText("Second")).toHaveValue("15:00")
  expect(refresh).toHaveBeenCalledOnce()
  await choose(t.signapse)
  expect(screen.getByLabelText("Schedule language")).toHaveValue("fr")
  expect(submit).not.toHaveBeenCalled()
})
it("does not offer dead-end editor actions without template update permission", () => {
  render(
    <Harness
      scope={{
        ...context,
        permissions: permissions.filter(
          (p) => p !== "telegram-template:update"
        ),
      }}
    />
  )
  expect(screen.queryByText(t.create)).toBeNull()
  expect(screen.queryByText(t.edit)).toBeNull()
  expect(screen.getByRole("combobox")).toHaveTextContent(gold.name)
})
it.each([use, "telegram-template:create", "telegram-template:update"])(
  "preserves a dirty editor while %s is revoked",
  async (permission) => {
    const user = userEvent.setup()
    const confirm = vi
      .spyOn(window, "confirm")
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true)
    const mounted = vi.fn()
    type Editor = Parameters<ScheduleTemplateJourneyProps["renderEditor"]>[0]
    let stale: Editor["onApplied"] | undefined
    function Draft({ onApplied, onBack, canApply, readOnly }: Editor) {
      const [draft, setDraft] = useState(() => {
        mounted()
        return ""
      })
      return (
        <section>
          <input
            aria-label="Draft"
            readOnly={readOnly}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <button disabled={!canApply} onClick={() => onApplied(12)}>
            Apply
          </button>
          <button onClick={() => onBack(!!draft)}>Cancel</button>
        </section>
      )
    }
    const editor: ScheduleTemplateJourneyProps["renderEditor"] = (props) => {
      stale ??= props.onApplied
      return <Draft {...props} />
    }
    const view = (scope: ScheduleTemplateContext) => (
      <Harness scope={scope} editor={editor} />
    )
    const revoked = {
      ...context,
      permissions: permissions.filter((p) => p !== permission),
    }
    const { rerender } = render(view(context))
    await user.click(screen.getByText(t.create))
    await user.click(screen.getByText(t.confirmCreate))
    await user.type(screen.getByLabelText("Draft"), "Unsaved")
    rerender(view(revoked))
    expect(screen.getByText(t.applyUnavailable)).toBeVisible()
    expect(screen.getByText("Apply")).toBeDisabled()
    expect(screen.getByLabelText("Draft")).toHaveValue("Unsaved")
    await act(async () => stale?.(12))
    await user.click(screen.getByText("Cancel"))
    expect(confirm).toHaveBeenCalledWith(en.telegramDraft.unsaved)
    rerender(view(context))
    await act(async () => stale?.(12))
    expect(screen.getByLabelText("Draft")).toHaveValue("Unsaved")
    expect(screen.getByText("Apply")).toBeEnabled()
    expect(mounted).toHaveBeenCalledOnce()
    rerender(view(revoked))
    await user.click(screen.getByText("Cancel"))
    rerender(view(context))
    expect(screen.getByRole("combobox")).toHaveTextContent(gold.name)
    expect(refresh).not.toHaveBeenCalled()
    expect(submit).not.toHaveBeenCalled()
  }
)
it("ignores an Apply callback after template read is revoked", async () => {
  const user = userEvent.setup()
  let complete: ((id: number) => void) | undefined
  const { rerender } = render(
    <Harness
      editor={({ onApplied }) => {
        complete = onApplied
        return null
      }}
    />
  )
  await user.click(screen.getByText(t.create))
  await user.click(screen.getByText(t.confirmCreate))
  rerender(<Harness scope={{ ...context, permissions: [update] }} />)
  expect(screen.getByText(t.back)).toBeVisible()
  await act(async () => complete?.(12))
  expect(refresh).not.toHaveBeenCalled()
  rerender(<Harness />)
  await user.click(screen.getByText(t.back))
  expect(screen.getByRole("combobox")).toHaveTextContent(gold.name)
})
it("shows readback metadata while reloading, and blocks unavailable new IDs", async () => {
  const user = userEvent.setup()
  const { rerender } = render(
    <Harness
      scope={{ ...context, catalog: { accountId: 1, state: "error" } }}
    />
  )
  expect(screen.getByRole("combobox")).toHaveTextContent(gold.name)
  expect(screen.getByRole("status")).toHaveTextContent("English from template")
  await user.click(screen.getByText(t.retry))
  expect(refresh).toHaveBeenCalledOnce()
  rerender(
    <Harness key="new" scope={{ ...context, schedule: null }} initial={77} />
  )
  expect(screen.getByRole("alert")).toHaveTextContent(t.missing)
  expect(screen.getByText("Save")).toBeDisabled()
})
