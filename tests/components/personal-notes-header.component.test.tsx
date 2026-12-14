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
import type { Value } from "platejs"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const { createNote, deleteNote, getNote, getNotes, updateNote } = vi.hoisted(
  () => ({
    createNote: vi.fn(),
    deleteNote: vi.fn(),
    getNote: vi.fn(),
    getNotes: vi.fn(),
    updateNote: vi.fn(),
  })
)
vi.mock("@/app/api/personal-notes/action", () => ({
  createPersonalNote: createNote,
  deletePersonalNote: deleteNote,
  getPersonalNote: getNote,
  getPersonalNotes: getNotes,
  updatePersonalNote: updateNote,
}))
vi.mock("@/components/editor/plate-editor", () => ({
  PlateEditor: ({
    initialValue,
    onValueChange,
  }: {
    initialValue: Value
    onValueChange?: (value: Value) => void
  }) => {
    if (!onValueChange) {
      return (
        <div data-testid="note-content">{JSON.stringify(initialValue)}</div>
      )
    }

    const firstChild = initialValue[0]?.children[0]
    return (
      <textarea
        aria-label="Note content"
        defaultValue={
          firstChild && "text" in firstChild ? String(firstChild.text) : ""
        }
        onChange={(event) =>
          onValueChange(noteContent(event.currentTarget.value))
        }
      />
    )
  },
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

const summary: PersonalNoteSummaryResponse = {
  id: 31,
  title: "Account research",
  contentSchemaVersion: 1,
  createdDate: "2026-07-29T00:00:00Z",
  lastModifiedDate: "2026-07-29T00:00:00Z",
}

function noteContent(text: string): Value {
  return [{ type: "p", children: [{ text }] }]
}

const note: PersonalNoteResponse = {
  ...summary,
  content: noteContent("Private account note"),
}

beforeEach(() => {
  createNote.mockReset()
  deleteNote.mockReset()
  getNote.mockReset()
  getNotes.mockReset()
  updateNote.mockReset()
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

it.each(["closing the sheet", "switching notes", "creating a new note"])(
  "keeps the draft available to retry after a failed save while %s",
  async (transition) => {
    const otherNote = { ...summary, id: 32, title: "Other research" }
    getNotes.mockResolvedValue({
      content: [summary, otherNote],
      number: 0,
      numberOfElements: 2,
      totalElements: 2,
      totalPages: 1,
      empty: false,
      last: true,
    })
    getNote.mockResolvedValue(note)
    const draft = "Unsaved research"
    const content = noteContent(draft)
    updateNote
      .mockResolvedValueOnce({ success: false, error: "Fixture save failure" })
      .mockResolvedValueOnce({ success: true, data: { ...note, content } })

    const user = userEvent.setup()
    render(
      <LocalizationProvider locale="en" dictionary={en}>
        <PermissionProvider
          permissions={[
            "personal-note:read",
            "personal-note:update",
            "personal-note:create",
          ]}
        >
          <PersonalNotesQuickSheet />
        </PermissionProvider>
      </LocalizationProvider>
    )

    await user.click(
      screen.getByRole("button", { name: en.personalNotes.trigger })
    )
    const editor = await screen.findByRole("textbox", { name: "Note content" })
    await user.clear(editor)
    await user.type(editor, draft)
    expect(updateNote).not.toHaveBeenCalled()

    if (transition === "closing the sheet") {
      await user.keyboard("{Escape}")
    } else {
      const buttonName =
        transition === "switching notes"
          ? otherNote.title
          : en.personalNotes.draftLabel
      await user.click(screen.getByRole("button", { name: buttonName }))
    }

    expect(await screen.findByRole("alert")).toHaveTextContent(
      en.personalNotes.saveError
    )
    expect(
      screen.getByRole("dialog", { name: en.personalNotes.trigger })
    ).toBeVisible()
    expect(screen.getByRole("textbox", { name: "Note content" })).toHaveValue(
      draft
    )
    expect(
      screen.getByRole("button", { name: summary.title! })
    ).toHaveAttribute("aria-current", "true")
    expect(getNote).toHaveBeenCalledTimes(1)
    const request = { title: summary.title, content, contentSchemaVersion: 1 }
    expect(updateNote).toHaveBeenCalledExactlyOnceWith(summary.id, request)

    await user.click(screen.getByRole("button", { name: en.common.save }))

    expect(await screen.findByText(en.personalNotes.saved)).toBeInTheDocument()
    expect(updateNote).toHaveBeenCalledTimes(2)
    expect(updateNote).toHaveBeenNthCalledWith(2, summary.id, request)
  }
)

it("does not save a blank new draft with Save, Ctrl+S, or close", async () => {
  getNotes.mockResolvedValue({
    content: [],
    number: 0,
    numberOfElements: 0,
    totalElements: 0,
    totalPages: 0,
    empty: true,
    last: true,
  })
  const user = userEvent.setup()
  render(
    <LocalizationProvider locale="en" dictionary={en}>
      <PermissionProvider
        permissions={["personal-note:read", "personal-note:create"]}
      >
        <PersonalNotesQuickSheet />
      </PermissionProvider>
    </LocalizationProvider>
  )

  await user.click(
    screen.getByRole("button", { name: en.personalNotes.trigger })
  )
  const editor = await screen.findByRole("textbox", { name: "Note content" })
  const save = screen.getByRole("button", { name: en.common.save })
  expect(save).toBeDisabled()

  editor.focus()
  await user.keyboard("{Control>}s{/Control}")
  await user.keyboard("{Escape}")

  expect(createNote).not.toHaveBeenCalled()
  expect(
    screen.queryByRole("dialog", { name: en.personalNotes.trigger })
  ).toBeNull()
})

it("creates a meaningful note with a null title and no placeholder persistence", async () => {
  const created: PersonalNoteResponse = {
    id: 41,
    title: null,
    contentSchemaVersion: 1,
    content: noteContent("A saved body"),
    createdDate: "2026-07-29T00:00:00Z",
    lastModifiedDate: "2026-07-29T00:00:00Z",
  }
  getNotes.mockResolvedValue({
    content: [],
    number: 0,
    numberOfElements: 0,
    totalElements: 0,
    totalPages: 0,
    empty: true,
    last: true,
  })
  createNote.mockResolvedValue({ success: true, data: created })
  const user = userEvent.setup()
  render(
    <LocalizationProvider locale="en" dictionary={en}>
      <PermissionProvider
        permissions={["personal-note:read", "personal-note:create"]}
      >
        <PersonalNotesQuickSheet />
      </PermissionProvider>
    </LocalizationProvider>
  )

  await user.click(
    screen.getByRole("button", { name: en.personalNotes.trigger })
  )
  const editor = await screen.findByRole("textbox", { name: "Note content" })
  await user.type(editor, "A saved body")
  await user.click(screen.getByRole("button", { name: en.common.save }))

  await screen.findByText(en.personalNotes.saved)
  expect(screen.getByRole("textbox", { name: "Note content" })).toHaveValue(
    "A saved body"
  )
  expect(createNote).toHaveBeenCalledOnce()
  const formData = createNote.mock.calls[0]?.[0] as FormData
  expect(JSON.parse(String(formData.get("request")))).toEqual({
    title: null,
    content: noteContent("A saved body"),
    contentSchemaVersion: 1,
  })
  expect(
    screen.getByRole("button", { name: en.personalNotes.untitled })
  ).toBeVisible()
})

it("shows the localized fallback for null and empty legacy titles and reads empty legacy content", async () => {
  const untitledNotes: PersonalNoteSummaryResponse[] = [
    { ...summary, id: 51, title: null },
    { ...summary, id: 52, title: "" },
  ]
  getNotes.mockResolvedValue({
    content: untitledNotes,
    number: 0,
    numberOfElements: 2,
    totalElements: 2,
    totalPages: 1,
    empty: false,
    last: true,
  })
  getNote.mockImplementation(async (id: number) => ({
    ...note,
    id,
    title: id === 51 ? null : "",
    content: noteContent(""),
  }))
  const user = userEvent.setup()
  render(
    <LocalizationProvider locale="en" dictionary={en}>
      <PermissionProvider permissions={["personal-note:read"]}>
        <PersonalNotesQuickSheet />
      </PermissionProvider>
    </LocalizationProvider>
  )

  await user.click(
    screen.getByRole("button", { name: en.personalNotes.trigger })
  )
  expect(
    await screen.findAllByRole("button", { name: en.personalNotes.untitled })
  ).toHaveLength(2)
  expect(await screen.findByTestId("note-content")).toHaveTextContent(
    '"text":""'
  )
  expect(updateNote).not.toHaveBeenCalled()
})

it("keeps unsupported note versions read only", async () => {
  const unsupported = { ...summary, contentSchemaVersion: 2 }
  getNotes.mockResolvedValue({
    content: [unsupported],
    number: 0,
    numberOfElements: 1,
    totalElements: 1,
    totalPages: 1,
    empty: false,
    last: true,
  })
  getNote.mockResolvedValue({ ...note, contentSchemaVersion: 2 })
  const user = userEvent.setup()
  render(
    <LocalizationProvider locale="en" dictionary={en}>
      <PermissionProvider
        permissions={["personal-note:read", "personal-note:update"]}
      >
        <PersonalNotesQuickSheet />
      </PermissionProvider>
    </LocalizationProvider>
  )

  await user.click(
    screen.getByRole("button", { name: en.personalNotes.trigger })
  )
  expect(
    await screen.findByText(en.personalNotes.unsupportedTitle)
  ).toBeVisible()
  expect(screen.queryByRole("textbox", { name: "Note content" })).toBeNull()
  expect(updateNote).not.toHaveBeenCalled()
})

it("keeps the delete confirmation and selected note when deletion fails", async () => {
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
  deleteNote.mockResolvedValue({ success: false, error: "Delete unavailable" })
  const user = userEvent.setup()
  render(
    <LocalizationProvider locale="en" dictionary={en}>
      <PermissionProvider
        permissions={["personal-note:read", "personal-note:delete"]}
      >
        <PersonalNotesQuickSheet />
      </PermissionProvider>
    </LocalizationProvider>
  )

  await user.click(
    screen.getByRole("button", { name: en.personalNotes.trigger })
  )
  await screen.findByTestId("note-content")
  await user.click(
    screen.getByRole("button", { name: "Actions for Account research" })
  )
  await user.click(
    await screen.findByRole("menuitem", { name: en.personalNotes.delete })
  )
  let dialog = screen.getByRole("alertdialog")
  await user.click(
    within(dialog).getByRole("button", { name: en.common.cancel })
  )
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
  expect(deleteNote).not.toHaveBeenCalled()

  await user.click(
    screen.getByRole("button", { name: "Actions for Account research" })
  )
  await user.click(
    await screen.findByRole("menuitem", { name: en.personalNotes.delete })
  )
  dialog = screen.getByRole("alertdialog")
  await user.click(
    within(dialog).getByRole("button", { name: en.personalNotes.delete })
  )

  expect(await within(dialog).findByText("Delete unavailable")).toBeVisible()
  await user.click(
    within(dialog).getByRole("button", { name: en.common.cancel })
  )
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
  expect(screen.getByRole("button", { name: summary.title! })).toHaveAttribute(
    "aria-current",
    "true"
  )
  expect(deleteNote).toHaveBeenCalledExactlyOnceWith(summary.id)
})

it("selects the remaining note or returns to an empty draft after deletion", async () => {
  const otherNote = { ...summary, id: 32, title: "Other research" }
  getNotes.mockResolvedValue({
    content: [summary, otherNote],
    number: 0,
    numberOfElements: 2,
    totalElements: 2,
    totalPages: 1,
    empty: false,
    last: true,
  })
  getNote.mockImplementation(async (id: number) => ({
    ...note,
    id,
    title: id === summary.id ? summary.title : otherNote.title,
  }))
  deleteNote.mockResolvedValue({ success: true, data: undefined })
  const user = userEvent.setup()
  render(
    <LocalizationProvider locale="en" dictionary={en}>
      <PermissionProvider
        permissions={[
          "personal-note:read",
          "personal-note:create",
          "personal-note:delete",
        ]}
      >
        <PersonalNotesQuickSheet />
      </PermissionProvider>
    </LocalizationProvider>
  )

  await user.click(
    screen.getByRole("button", { name: en.personalNotes.trigger })
  )
  await screen.findByTestId("note-content")
  await user.click(
    screen.getByRole("button", { name: "Actions for Account research" })
  )
  await user.click(
    await screen.findByRole("menuitem", { name: en.personalNotes.delete })
  )
  let dialog = screen.getByRole("alertdialog")
  await user.click(
    within(dialog).getByRole("button", { name: en.personalNotes.delete })
  )

  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: otherNote.title })
    ).toHaveAttribute("aria-current", "true")
  )
  expect(getNote).toHaveBeenLastCalledWith(otherNote.id)

  await user.click(
    screen.getByRole("button", { name: "Actions for Other research" })
  )
  await user.click(
    await screen.findByRole("menuitem", { name: en.personalNotes.delete })
  )
  dialog = screen.getByRole("alertdialog")
  await user.click(
    within(dialog).getByRole("button", { name: en.personalNotes.delete })
  )

  expect(
    await screen.findByRole("textbox", { name: "Note content" })
  ).toBeVisible()
  const noteList = screen.getByRole("complementary", {
    name: en.personalNotes.listLabel,
  })
  const draftRow = within(noteList)
    .getAllByText(en.personalNotes.draftLabel)
    .find((element) => element.closest('[role="listitem"]'))
  expect(draftRow).toBeVisible()
  expect(deleteNote).toHaveBeenCalledTimes(2)
})
