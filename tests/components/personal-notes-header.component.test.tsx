// @vitest-environment jsdom

import { act, cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const { getNote, getNotes } = vi.hoisted(() => ({
  getNote: vi.fn(),
  getNotes: vi.fn(),
}))
vi.mock("@/app/api/personal-notes/action", () => ({
  createPersonalNote: vi.fn(),
  deletePersonalNote: vi.fn(),
  getPersonalNote: getNote,
  getPersonalNotes: getNotes,
  updatePersonalNote: vi.fn(),
}))
vi.mock("@/components/editor/plate-editor", () => ({
  PlateEditor: ({ initialValue }: { initialValue: unknown }) => (
    <div data-testid="note-content">{JSON.stringify(initialValue)}</div>
  ),
}))

import { en } from "@/app/lib/i18n/dictionaries/en"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { CURRENT_WORKSPACE_CHANGED_EVENT } from "@/app/lib/workspaces/events"
import type {
  PersonalNoteResponse,
  PersonalNoteSummaryResponse,
} from "@/app/lib/personal-notes/definitions"
import { PermissionProvider } from "@/components/permission-provider"
import { PersonalNotesQuickSheet } from "@/components/personal-notes-quick-sheet"

beforeEach(() => {
  getNote.mockReset()
  getNotes.mockReset()
})

afterEach(cleanup)

it("opens personal notes with read permission and no workspace context", async () => {
  getNotes.mockResolvedValue({
    content: [],
    number: 0,
    totalElements: 0,
    totalPages: 0,
    empty: true,
    last: true,
  })
  const user = userEvent.setup()
  render(
    <LocalizationProvider locale="en" dictionary={en}>
      <PermissionProvider permissions={["personal-note:read"]}>
        <PersonalNotesQuickSheet />
      </PermissionProvider>
    </LocalizationProvider>
  )

  await user.click(screen.getByRole("button", { name: "Notes" }))
  await waitFor(() => expect(getNotes).toHaveBeenCalledOnce())
  expect(screen.getByRole("dialog")).toBeVisible()
})

it("keeps account-scoped note content and read access after a workspace change", async () => {
  const summary: PersonalNoteSummaryResponse = {
    id: 31,
    title: "Account research",
    contentSchemaVersion: 1,
    createdDate: "2026-07-29T00:00:00Z",
    lastModifiedDate: "2026-07-29T00:00:00Z",
  }
  const note: PersonalNoteResponse = {
    ...summary,
    content: [{ type: "p", children: [{ text: "Private account note" }] }],
  }
  getNotes.mockResolvedValue({
    content: [summary],
    number: 0,
    numberOfElements: 1,
    totalElements: 1,
    totalPages: 1,
    empty: false,
    last: true,
  })
  getNote.mockResolvedValue(note)
  const user = userEvent.setup()
  render(
    <LocalizationProvider locale="en" dictionary={en}>
      <PermissionProvider permissions={["personal-note:read"]}>
        <PersonalNotesQuickSheet />
      </PermissionProvider>
    </LocalizationProvider>
  )

  await user.click(screen.getByRole("button", { name: "Notes" }))
  expect(await screen.findByTestId("note-content")).toHaveTextContent(
    "Private account note"
  )

  act(() => {
    window.dispatchEvent(
      new CustomEvent(CURRENT_WORKSPACE_CHANGED_EVENT, {
        detail: { workspaceId: 8 },
      })
    )
  })

  expect(screen.getByTestId("note-content")).toHaveTextContent(
    "Private account note"
  )
  expect(screen.getByRole("dialog", { name: "Notes" })).toBeVisible()
  expect(getNotes).toHaveBeenCalledOnce()
  expect(getNote).toHaveBeenCalledWith(summary.id)
})
