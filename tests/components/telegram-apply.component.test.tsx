// @vitest-environment jsdom
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import {
  TemplateApply,
  TemplateLengthNotice,
  type ApplyCheck,
  type ApplyProps,
} from "@/app/[lang]/(main)/telegram/templates/editor/apply"

afterEach(cleanup)
const t = en.telegramApply
const warning = {
  target: "block:1",
  message: "Check the asset",
  severity: "warning",
} as const
const error = {
  target: "name",
  message: "Name is in use",
  severity: "error",
} as const
function ready(confirm = vi.fn(async () => ({ kind: "applied" }) as const)) {
  return {
    kind: "ready",
    schedules: 3,
    workspaces: 2,
    warnings: [warning],
    confirm,
  } as const satisfies ApplyCheck
}
function view(props: Partial<ApplyProps>) {
  return (
    <LocalizationProvider dictionary={en} locale="en">
      <TemplateApply saved draftKey="a" {...props} />
    </LocalizationProvider>
  )
}
async function start(props: Partial<ApplyProps>) {
  const user = userEvent.setup()
  const result = render(view(props))
  const trigger = screen.getByRole("button", { name: t.apply })
  await user.click(trigger)
  const dialog = within(await screen.findByRole("dialog"))
  return { user, trigger, dialog, ...result }
}
it.each([3199, 3200, 4000, 4001])(
  "warns about preview length at %i without blocking",
  (length) => {
    render(
      <LocalizationProvider dictionary={en} locale="en">
        <TemplateLengthNotice length={length} />
      </LocalizationProvider>
    )
    if (length < 3200) expect(screen.queryByRole("status")).toBeNull()
    else
      expect(screen.getByRole("status")).toHaveTextContent(
        length > 4000 ? t.over.replace("{count}", "1") : t.near
      )
  }
)
it("requires both a successful save and permission to validate", () => {
  const ui = render(view({ saved: false, validate: vi.fn() }))
  expect(screen.getByRole("button")).toBeDisabled()
  ui.rerender(view({}))
  expect(screen.getByRole("button")).toBeDisabled()
})
it("checks the impact first and restores trigger focus on cancel", async () => {
  const check = ready()
  const { user, trigger, dialog } = await start({ validate: async () => check })
  expect(
    dialog.getByText(
      t.impact.replace("{schedules}", "3").replace("{workspaces}", "2")
    )
  ).toBeVisible()
  expect(dialog.getByText(warning.message)).toBeVisible()
  await user.keyboard("{Escape}")
  await waitFor(() => expect(trigger).toHaveFocus())
  expect(check.confirm).not.toHaveBeenCalled()
})
it("keeps errors blocking and sends focus back to the related field", async () => {
  const onIssues = vi.fn(),
    onFocus = vi.fn()
  const { user, dialog } = await start({
    validate: async () => ({ kind: "invalid", issues: [warning, error] }),
    onIssues,
    onFocus,
  })
  expect(dialog.queryByRole("button", { name: t.apply })).toBeNull()
  expect(onIssues).toHaveBeenCalledWith([warning, error])
  await user.click(dialog.getByRole("button", { name: error.message }))
  await waitFor(() => expect(onFocus).toHaveBeenCalledWith("name"))
})
it.each(["library", "schedule"] as const)(
  "offers %s after explicit confirmation",
  async (choice) => {
    const check = ready(),
      onLibrary = vi.fn(),
      onCreateSchedule = vi.fn()
    const { user, dialog } = await start({
      validate: async () => check,
      onLibrary,
      onCreateSchedule,
      previewLength: 4001,
    })
    expect(dialog.getByText(t.over.replace("{count}", "1"))).toBeVisible()
    await user.click(dialog.getByRole("button", { name: t.apply }))
    expect(check.confirm).toHaveBeenCalledOnce()
    expect(dialog.getByText(t.edit)).toBeVisible()
    await user.click(dialog.getByRole("button", { name: t[choice] }))
    await waitFor(() =>
      expect(
        choice === "library" ? onLibrary : onCreateSchedule
      ).toHaveBeenCalledOnce()
    )
  }
)
it("automatically returns to the source schedule only after success", async () => {
  const onReturnToSchedule = vi.fn()
  const { user, dialog } = await start({
    validate: async () => ready(),
    onReturnToSchedule,
  })
  expect(onReturnToSchedule).not.toHaveBeenCalled()
  await user.click(dialog.getByRole("button", { name: t.apply }))
  expect(onReturnToSchedule).toHaveBeenCalledOnce()
})
it.each([false, true])(
  "offers denied users a copy only with create access (%s)",
  async (allowed) => {
    const onCopy = vi.fn()
    const { user, dialog } = await start({
      validate: async () => ({ kind: "denied" }),
      onCopy: allowed ? onCopy : undefined,
    })
    expect(dialog.getByText(t.denied)).toBeVisible()
    const copy = dialog.queryByRole("button", { name: en.telegramDraft.copy })
    if (!allowed) expect(copy).toBeNull()
    else {
      await user.click(copy!)
      await waitFor(() => expect(onCopy).toHaveBeenCalledOnce())
    }
  }
)
it.each(["stale", "failed"] as const)(
  "requires a fresh check and confirmation after %s",
  async (kind) => {
    const confirm = vi.fn(async () => ({ kind }))
    const next = ready()
    const validate = vi
      .fn()
      .mockResolvedValueOnce({ ...ready(), confirm })
      .mockResolvedValueOnce(next)
    const { user, dialog } = await start({ validate })
    await user.click(dialog.getByRole("button", { name: t.apply }))
    expect(dialog.getByText(t[kind])).toBeVisible()
    await user.click(dialog.getByRole("button", { name: t.retry }))
    expect(validate).toHaveBeenCalledTimes(2)
    expect(confirm).toHaveBeenCalledOnce()
    expect(next.confirm).not.toHaveBeenCalled()
  }
)
it("keeps the editor open if confirmation discovers a new error", async () => {
  const onReturnToSchedule = vi.fn()
  const onIssues = vi.fn()
  const { user, dialog } = await start({
    validate: async () => ({
      ...ready(),
      confirm: async () => ({ kind: "invalid", issues: [error] }),
    }),
    onReturnToSchedule,
    onIssues,
  })
  await user.click(dialog.getByRole("button", { name: t.apply }))
  expect(dialog.getByText(error.message)).toBeVisible()
  expect(dialog.queryByRole("button", { name: t.apply })).toBeNull()
  expect(onIssues).toHaveBeenLastCalledWith([error])
  expect(onReturnToSchedule).not.toHaveBeenCalled()
})

it("does not return a late success to a different draft", async () => {
  const pending = Promise.withResolvers<{ kind: "applied" }>()
  const onReturnToSchedule = vi.fn()
  const validate = async () => ({ ...ready(), confirm: () => pending.promise })
  const { user, dialog, rerender } = await start({
    validate,
    onReturnToSchedule,
  })
  await user.click(dialog.getByRole("button", { name: t.apply }))
  rerender(view({ validate, onReturnToSchedule, draftKey: "other" }))
  await act(async () => pending.resolve({ kind: "applied" }))
  expect(onReturnToSchedule).not.toHaveBeenCalled()
})

it.each([{ saved: false }, { draftKey: "b" }])(
  "ignores obsolete asynchronous validation for %o",
  async (replacement) => {
    const pending = Promise.withResolvers<ApplyCheck>()
    const onIssues = vi.fn(),
      validate = () => pending.promise
    const { rerender } = await start({ onIssues, validate })
    rerender(view({ onIssues, validate, ...replacement }))
    await act(async () => pending.resolve(ready()))
    expect(onIssues).not.toHaveBeenCalled()
    expect(screen.queryByRole("dialog")).toBeNull()
  }
)
