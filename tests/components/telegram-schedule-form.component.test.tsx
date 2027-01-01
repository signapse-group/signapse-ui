// @vitest-environment jsdom

import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { routerRefresh } = vi.hoisted(() => ({
  routerRefresh: vi.fn(),
}))

vi.mock("@/app/api/telegram/action", () => ({
  createTelegramMarketAnalysisSchedule: vi.fn(),
  updateTelegramMarketAnalysisSchedule: vi.fn(),
}))

const { applied, details } = vi.hoisted(() => ({
  applied: vi.fn(),
  details: vi.fn(),
}))
vi.mock("@/app/api/telegram/templates", () => ({
  getAppliedTemplates: applied,
  getTemplate: details,
}))
import type { ScheduleFormTemplateAccess } from "@/app/[lang]/(main)/telegram/telegram-schedule-form"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: routerRefresh }),
}))

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}))

import {
  createTelegramMarketAnalysisSchedule,
  updateTelegramMarketAnalysisSchedule,
} from "@/app/api/telegram/action"
import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import type { TelegramMarketAnalysisScheduleResponse } from "@/app/lib/telegram/definitions"
import {
  CreateTelegramScheduleDialog,
  UpdateTelegramScheduleDialog,
} from "@/app/[lang]/(main)/telegram/telegram-schedule-form"

const props = {
  activeDestinations: [
    {
      id: 8,
      botConnectionId: 1,
      chatType: "PRIVATE" as const,
      displayLabel: "Operations",
      status: "ACTIVE" as const,
    },
  ],
  currentWorkspace: { id: 7, name: "Workspace" },
  watchlistAssets: [
    {
      id: 10,
      assetId: 9,
      assetName: "Gold",
      assetSymbol: "GOLD",
      assetType: "COMMODITY",
      createdDate: "2026-07-29T00:00:00Z",
    },
  ],
  languages: [{ id: 1, isoCode: "en", name: "English" }],
  languageCatalogError: false,
  canCreate: true,
}

const response: TelegramMarketAnalysisScheduleResponse = {
  canEdit: true,
  lastRun: null,
  id: 11,
  name: "Morning analysis",
  workspaceId: 7,
  workspaceName: "Workspace",
  timezone: "Asia/Bangkok",
  localTimes: ["09:00"],
  status: "ACTIVE",
  destination: props.activeDestinations[0],
  asset: {
    assetId: 9,
    assetName: "Gold",
    assetSymbol: "GOLD",
  },
  outputLanguage: null,
}

const selectControlledWarning =
  "Base UI: A component is changing the uncontrolled value state of Select to be controlled."

function renderWithLocalization(children: React.ReactNode) {
  return render(
    <LocalizationProvider locale="vi" dictionary={viDictionary}>
      {children}
    </LocalizationProvider>
  )
}

async function openCreateDialog() {
  renderWithLocalization(<CreateTelegramScheduleDialog {...props} />)
  const user = userEvent.setup()
  await user.click(
    screen.getByRole("button", {
      name: viDictionary.telegram.schedule.createSchedule,
    })
  )
  return { dialog: screen.getByRole("dialog"), user }
}

async function fillValidSchedule(
  dialog: HTMLElement,
  user: ReturnType<typeof userEvent.setup>
) {
  await user.type(
    within(dialog).getByLabelText(viDictionary.telegram.schedule.nameLabel),
    "Morning analysis"
  )
  await user.click(
    within(dialog).getByRole("combobox", {
      name: viDictionary.telegram.schedule.assetLabel,
    })
  )
  await user.click(await screen.findByRole("option", { name: /GOLD/ }))
  await user.type(
    within(dialog).getByLabelText(
      viDictionary.telegram.schedule.localTimeRowLabel.replace("{index}", "1")
    ),
    "09:00"
  )
}

async function selectActiveDestination(
  dialog: HTMLElement,
  user: ReturnType<typeof userEvent.setup>
) {
  await user.click(
    within(dialog).getByRole("combobox", {
      name: viDictionary.telegram.schedule.destinationLabel,
    })
  )
  await user.click(
    await screen.findByRole("option", {
      name: props.activeDestinations[0].displayLabel,
    })
  )
}

async function selectUtcTimezone(
  dialog: HTMLElement,
  user: ReturnType<typeof userEvent.setup>
) {
  const timezone = within(dialog).getByRole("combobox", {
    name: viDictionary.telegram.schedule.timezoneLabel,
  })

  await user.click(timezone)
  await user.click(await screen.findByRole("option", { name: /UTC — UTC$/ }))
}

function expectNoSelectControlledWarning(calls: unknown[][]) {
  expect(
    calls.some((call) =>
      call.some(
        (argument) =>
          typeof argument === "string" &&
          argument.includes(selectControlledWarning)
      )
    )
  ).toBe(false)
}

describe("Telegram schedule form behavior", () => {
  afterEach(() => {
    cleanup()
  })

  beforeEach(() => {
    vi.mocked(createTelegramMarketAnalysisSchedule).mockReset()
    vi.mocked(updateTelegramMarketAnalysisSchedule).mockReset()
    routerRefresh.mockReset()
  })

  it("keeps an API-valid timezone alias selected and unchanged in Edit", async () => {
    const user = userEvent.setup()
    const savedSchedule = { ...response, timezone: "Asia/Ho_Chi_Minh" }

    renderWithLocalization(
      <UpdateTelegramScheduleDialog
        schedule={savedSchedule}
        activeDestinations={props.activeDestinations}
        watchlistAssets={props.watchlistAssets}
        languages={props.languages}
        languageCatalogError={false}
        assetEditable
        assetPreservedReason="otherWorkspace"
        canUpdate
      />
    )

    await user.click(
      screen.getByRole("button", {
        name: viDictionary.telegram.schedule.editTrigger,
      })
    )
    const dialog = screen.getByRole("dialog")
    const timezone = within(dialog).getByRole("combobox", {
      name: viDictionary.telegram.schedule.timezoneLabel,
    })
    expect((timezone as HTMLInputElement).value).toContain("Asia/Ho_Chi_Minh")

    await user.clear(
      within(dialog).getByLabelText(viDictionary.telegram.schedule.nameLabel)
    )
    await user.type(
      within(dialog).getByLabelText(viDictionary.telegram.schedule.nameLabel),
      "Updated morning analysis"
    )
    vi.mocked(updateTelegramMarketAnalysisSchedule).mockResolvedValueOnce({
      success: false,
      error: "Update rejected",
    })
    await user.click(
      within(dialog).getByRole("button", {
        name: viDictionary.telegram.schedule.saveSchedule,
      })
    )

    await waitFor(() =>
      expect(updateTelegramMarketAnalysisSchedule).toHaveBeenCalledWith(
        savedSchedule.id,
        expect.objectContaining({
          name: "Updated morning analysis",
          timezone: "Asia/Ho_Chi_Minh",
        })
      )
    )
  })

  it("prevents create when no active destination can be selected", () => {
    renderWithLocalization(
      <CreateTelegramScheduleDialog
        {...props}
        activeDestinations={[]}
        canCreate
      />
    )

    expect(
      screen.getByRole("button", {
        name: viDictionary.telegram.schedule.createSchedule,
      })
    ).toBeDisabled()
    expect(
      screen.getByText(
        viDictionary.telegram.schedule.createDisabledNoDestination
      )
    ).toBeVisible()
  })

  it("requires an explicit destination selection when creating a schedule", async () => {
    const { dialog, user } = await openCreateDialog()
    const destination = within(dialog).getByRole("combobox", {
      name: viDictionary.telegram.schedule.destinationLabel,
    })

    expect(destination).toHaveTextContent(
      viDictionary.telegram.destination.placeholder
    )

    await user.click(
      within(dialog).getByRole("button", {
        name: viDictionary.telegram.schedule.createSchedule,
      })
    )

    expect(
      screen.getByText(viDictionary.telegram.destinationRequired)
    ).toBeVisible()
    expect(createTelegramMarketAnalysisSchedule).not.toHaveBeenCalled()
  })

  it("shows accessible validation errors and submits normalized values", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined)

    try {
      const { dialog, user } = await openCreateDialog()
      const submit = within(dialog).getByRole("button", {
        name: viDictionary.telegram.schedule.createSchedule,
      })

      await user.click(submit)
      expect(
        screen.getByText(viDictionary.telegram.assetRequired)
      ).toBeVisible()
      expect(
        screen.getByText(viDictionary.telegram.localTimeInvalid)
      ).toBeVisible()

      await fillValidSchedule(dialog, user)
      await selectActiveDestination(dialog, user)
      await selectUtcTimezone(dialog, user)
      vi.mocked(createTelegramMarketAnalysisSchedule).mockResolvedValue({
        success: true,
        data: response,
      })
      await user.click(submit)

      await waitFor(() => {
        expect(createTelegramMarketAnalysisSchedule).toHaveBeenCalledWith({
          name: "Morning analysis",
          workspaceId: 7,
          destinationId: 8,
          assetId: 9,
          timezone: "UTC",
          localTimes: ["09:00"],
          outputLanguageIsoCode: undefined,
        })
      })
      await waitFor(() => expect(routerRefresh).toHaveBeenCalledTimes(1))
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
      expectNoSelectControlledWarning(consoleError.mock.calls)
    } finally {
      consoleError.mockRestore()
    }
  }, 10_000)

  it("keeps input and exposes retryable backend errors", async () => {
    const { dialog, user } = await openCreateDialog()
    expect(
      within(dialog).getByRole("combobox", {
        name: viDictionary.telegram.schedule.destinationLabel,
      })
    ).toHaveAttribute("aria-required", "true")
    await fillValidSchedule(dialog, user)
    await selectActiveDestination(dialog, user)
    vi.mocked(createTelegramMarketAnalysisSchedule).mockResolvedValue({
      success: false,
      error: "Backend refused the schedule",
    })

    await user.click(
      within(dialog).getByRole("button", {
        name: viDictionary.telegram.schedule.createSchedule,
      })
    )

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Backend refused the schedule"
      )
    )
    expect(
      within(screen.getByRole("dialog")).getByDisplayValue("Morning analysis")
    ).toBeInTheDocument()
    expect(routerRefresh).not.toHaveBeenCalled()
  })

  it("asks before closing a dirty schedule draft from the dialog close button", async () => {
    const { dialog, user } = await openCreateDialog()
    await user.type(
      within(dialog).getByLabelText(viDictionary.telegram.schedule.nameLabel),
      "Draft schedule"
    )
    await user.click(
      within(dialog).getAllByRole("button", {
        name: viDictionary.common.close,
      })[0]
    )

    const discardDialog = screen.getByRole("alertdialog")
    expect(dialog).toBeVisible()
    await user.click(
      within(discardDialog).getByRole("button", {
        name: viDictionary.telegram.schedule.discardAction,
      })
    )
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(routerRefresh).not.toHaveBeenCalled()
  })

  it("renders an accessible edit trigger and saves the active schedule", async () => {
    const user = userEvent.setup()
    renderWithLocalization(
      <UpdateTelegramScheduleDialog
        schedule={response}
        activeDestinations={props.activeDestinations}
        watchlistAssets={props.watchlistAssets}
        languages={props.languages}
        languageCatalogError={false}
        canUpdate
        assetEditable
        assetPreservedReason="otherWorkspace"
      />
    )

    await user.click(
      screen.getByRole("button", {
        name: viDictionary.telegram.schedule.editTrigger,
      })
    )
    const dialog = screen.getByRole("dialog")
    expect(
      within(dialog).getByDisplayValue("Morning analysis")
    ).toBeInTheDocument()
    await selectUtcTimezone(dialog, user)

    vi.mocked(updateTelegramMarketAnalysisSchedule).mockResolvedValue({
      success: true,
      data: response,
    })
    await user.click(
      within(dialog).getByRole("button", {
        name: viDictionary.telegram.schedule.saveSchedule,
      })
    )

    await waitFor(() =>
      expect(updateTelegramMarketAnalysisSchedule).toHaveBeenCalledWith(11, {
        name: "Morning analysis",
        workspaceId: 7,
        destinationId: 8,
        assetId: 9,
        timezone: "UTC",
        localTimes: ["09:00"],
        outputLanguageIsoCode: undefined,
      })
    )
    await waitFor(() => expect(routerRefresh).toHaveBeenCalledTimes(1))
  })

  it("keeps an edit draft and does not report success when update is rejected", async () => {
    const user = userEvent.setup()
    renderWithLocalization(
      <UpdateTelegramScheduleDialog
        schedule={{ ...response, workspaceId: 12, workspaceName: "Research" }}
        activeDestinations={props.activeDestinations}
        watchlistAssets={props.watchlistAssets}
        languages={props.languages}
        languageCatalogError={false}
        canUpdate
        assetEditable={false}
        assetPreservedReason="otherWorkspace"
      />
    )

    await user.click(
      screen.getByRole("button", {
        name: viDictionary.telegram.schedule.editTrigger,
      })
    )
    const dialog = screen.getByRole("dialog")
    const nameField = within(dialog).getByLabelText(
      viDictionary.telegram.schedule.nameLabel
    )
    await user.clear(nameField)
    await user.type(nameField, "Revised research schedule")
    vi.mocked(updateTelegramMarketAnalysisSchedule).mockResolvedValue({
      success: false,
      error: "Update rejected",
    })

    await user.click(
      within(dialog).getByRole("button", {
        name: viDictionary.telegram.schedule.saveSchedule,
      })
    )

    await waitFor(() =>
      expect(updateTelegramMarketAnalysisSchedule).toHaveBeenCalledWith(11, {
        name: "Revised research schedule",
        workspaceId: 12,
        destinationId: 8,
        assetId: 9,
        timezone: "Asia/Bangkok",
        localTimes: ["09:00"],
        outputLanguageIsoCode: undefined,
      })
    )
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Update rejected"
    )
    expect(
      within(screen.getByRole("dialog")).getByDisplayValue(
        "Revised research schedule"
      )
    ).toBeInTheDocument()
    expect(routerRefresh).not.toHaveBeenCalled()
  })
})

describe("Applied template integration", () => {
  const t = viDictionary.telegramScheduleTemplate
  const schedule = viDictionary.telegram.schedule
  const access: ScheduleFormTemplateAccess = {
    accountId: 16,
    permissions: ["*"],
    renderEditor: ({ onApplied, onBack, source }) => (
      <div>
        <span>{source.kind}</span>
        <button onClick={() => onApplied(72)}>Apply</button>
        <button onClick={() => onBack(false)}>Cancel</button>
      </div>
    ),
  }
  const current = {
    ...response,
    templateId: 43,
    templateName: "Existing",
    effectiveOutputLanguageIsoCode: "vi",
    outputLanguage: props.languages[0],
    localTimes: ["08:00", "15:15"],
  }
  const options = [
    { id: 43, name: "Existing", language: "vi" },
    { id: 72, name: "Newly applied", language: "en" },
  ]
  beforeEach(() => {
    applied.mockReset().mockResolvedValue({ data: options })
    details
      .mockReset()
      .mockResolvedValue({ data: { id: 43, schedules: [{ id: 99 }] } })
    vi.mocked(createTelegramMarketAnalysisSchedule)
      .mockReset()
      .mockResolvedValue({ success: false, error: "Rejected" })
    vi.mocked(updateTelegramMarketAnalysisSchedule)
      .mockReset()
      .mockResolvedValue({ success: false, error: "Rejected" })
  })
  afterEach(cleanup)
  async function edit(
    templateAccess = access,
    saved: TelegramMarketAnalysisScheduleResponse = current
  ) {
    const user = userEvent.setup()
    renderWithLocalization(
      <UpdateTelegramScheduleDialog
        {...props}
        schedule={saved}
        assetEditable
        assetPreservedReason="otherWorkspace"
        canUpdate
        templateAccess={templateAccess}
      />
    )
    await user.click(screen.getByRole("button", { name: schedule.editTrigger }))
    return user
  }
  const picker = () => screen.getByRole("combobox", { name: t.label })
  it("accepts a library handoff only after loading the applied catalog, and never posts on open", async () => {
    const user = userEvent.setup()
    const consume = vi.fn()
    renderWithLocalization(
      <CreateTelegramScheduleDialog
        {...props}
        templateAccess={access}
        initialTemplateId={72}
        onInitialTemplateConsumed={consume}
      />
    )
    const dialog = await screen.findByRole("dialog")
    await waitFor(() => expect(picker()).toHaveTextContent("Newly applied"))
    expect(consume).toHaveBeenCalledOnce()
    expect(createTelegramMarketAnalysisSchedule).not.toHaveBeenCalled()
    await fillValidSchedule(dialog, user)
    await selectActiveDestination(dialog, user)
    await user.click(
      within(dialog).getByRole("button", { name: schedule.createSchedule })
    )
    expect(createTelegramMarketAnalysisSchedule).toHaveBeenCalledWith(
      expect.objectContaining({ templateId: 72 }),
      16
    )
    expect(await screen.findByText("Rejected")).toBeVisible()
    expect(picker()).toHaveTextContent("Newly applied")
  })
  it("defaults to a copy when schedule links are redacted", async () => {
    const user = userEvent.setup()
    renderWithLocalization(
      <CreateTelegramScheduleDialog
        {...props}
        templateAccess={{
          ...access,
          permissions: [
            "telegram-market-analysis-schedule:create",
            "telegram-template:use",
            "telegram-template:read",
            "telegram-template:create",
            "telegram-template:update",
          ],
        }}
        initialTemplateId={43}
      />
    )
    await user.click(await screen.findByText(t.edit))
    expect(
      await screen.findByRole("radio", {
        name: viDictionary.telegramEditor.copy,
      })
    ).toBeChecked()
    expect(details).not.toHaveBeenCalled()
    expect(createTelegramMarketAnalysisSchedule).not.toHaveBeenCalled()
  })
  it("keeps a dirty two-time form on cancel and selects a shared copy after applying, without submitting", async () => {
    const user = await edit()
    expect(screen.getByText(schedule.localTimesDescription)).toHaveTextContent(
      "AM hoặc PM"
    )
    await user.type(screen.getByLabelText(schedule.nameLabel), " X")
    await user.click(await screen.findByText(t.create))
    expect(screen.queryByText("blank")).toBeNull()
    expect(screen.getByText(t.createHelp)).toBeVisible()
    await user.click(
      within(screen.getByRole("dialog", { name: t.create })).getByText(
        viDictionary.telegramEditor.cancel
      )
    )
    await user.click(await screen.findByText(t.create))
    await user.click(screen.getByText(t.confirmCreate))
    await user.click(await screen.findByText("Cancel"))
    await waitFor(() => expect(picker()).toHaveTextContent("Existing"))
    await user.click(await screen.findByText(t.edit))
    expect(
      await screen.findByRole("radio", {
        name: viDictionary.telegramEditor.copy,
      })
    ).toBeChecked()
    await user.click(screen.getByText(viDictionary.telegramEditor.continue))
    expect(await screen.findByText("copy")).toBeVisible()
    let finish!: () => void
    applied.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = () => resolve({ data: options })
      })
    )
    await user.click(screen.getByText("Apply"))
    expect(
      await screen.findByRole("combobox", { name: t.label })
    ).toHaveTextContent(t.loading)
    expect(screen.queryByText(t.unavailable)).toBeNull()
    finish()
    await waitFor(() => expect(picker()).toHaveTextContent("Newly applied"))
    expect(applied).toHaveBeenCalledTimes(2)
    expect(screen.getByLabelText(schedule.nameLabel)).toHaveValue(
      "Morning analysis X"
    )
    expect(updateTelegramMarketAnalysisSchedule).not.toHaveBeenCalled()
    await user.click(
      screen.getByRole("button", { name: schedule.saveSchedule })
    )
    expect(updateTelegramMarketAnalysisSchedule).toHaveBeenCalledWith(
      11,
      expect.objectContaining({
        templateId: 72,
        outputLanguageIsoCode: "en",
        localTimes: ["08:00", "15:15"],
      }),
      16
    )
  })
  it("requires an explicit reset after losing use permission, without exposing personal metadata", async () => {
    const user = await edit({
      ...access,
      permissions: ["telegram-market-analysis-schedule:update"],
    })
    expect(applied).not.toHaveBeenCalled()
    expect(screen.queryByText("Existing")).toBeNull()
    expect(
      screen.getByRole("button", { name: schedule.saveSchedule })
    ).toBeDisabled()
    await user.click(picker())
    await user.click(await screen.findByRole("option", { name: t.signapse }))
    await user.click(
      screen.getByRole("button", { name: schedule.saveSchedule })
    )
    expect(updateTelegramMarketAnalysisSchedule).toHaveBeenCalledWith(
      11,
      expect.objectContaining({
        templateId: null,
        outputLanguageIsoCode: "en",
      }),
      16
    )
  })
  it("does not treat a hidden template link as Signapse", async () => {
    const user = await edit(access, {
      ...response,
      templateId: null,
      templateName: null,
      effectiveOutputLanguageIsoCode: null,
    })
    expect(
      screen.getByRole("button", { name: schedule.saveSchedule })
    ).toBeDisabled()
    expect(picker()).not.toHaveTextContent(t.signapse)
    await user.click(picker())
    await user.click(await screen.findByRole("option", { name: t.signapse }))
    await user.click(
      screen.getByRole("button", { name: schedule.saveSchedule })
    )
    expect(updateTelegramMarketAnalysisSchedule).toHaveBeenCalledWith(
      11,
      expect.objectContaining({ templateId: null }),
      16
    )
  })
})
