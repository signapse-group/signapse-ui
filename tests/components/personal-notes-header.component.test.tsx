// @vitest-environment jsdom

import { act, cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import type { Value } from "platejs"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const {
  getNote,
  getNotes,
  getToken,
  updateContent,
  updateNote,
  startPendingImagePaste,
} = vi.hoisted(() => ({
    getNote: vi.fn(),
    getNotes: vi.fn(),
    getToken: vi.fn(),
    updateContent: vi.fn(),
    updateNote: vi.fn(),
    startPendingImagePaste: vi.fn(),
  }))
vi.mock("@clerk/nextjs", () => ({
  useAuth: () => ({ getToken }),
}))
vi.mock("@/app/api/personal-notes/action", () => ({
  createPersonalNote: vi.fn(),
  deletePersonalNote: vi.fn(),
  getPersonalNote: getNote,
  getPersonalNotes: getNotes,
  updatePersonalNote: updateNote,
}))
vi.mock("@/app/lib/personal-notes/update", () => ({
  updatePersonalNoteContent: updateContent,
}))
vi.mock("@/components/editor/plate-editor", () => ({
  PlateEditor: ({
    initialValue,
    imageUploadErrorIndex,
    onRetryImageUpload,
    onValueChange,
    pendingImagePastesRef,
    readOnly,
  }: {
    initialValue: Value
    imageUploadErrorIndex?: number | null
    onRetryImageUpload?: () => void
    onValueChange?: (value: Value) => void
    pendingImagePastesRef?: { current: Set<Promise<void>> }
    readOnly?: boolean
  }) => {
    const firstChild = initialValue[0]?.children[0]
    const initialText =
      firstChild && "text" in firstChild ? String(firstChild.text) : ""
    const [draft, setDraft] = useState(initialText)

    if (!onValueChange) {
      return (
        <div data-readonly={readOnly} data-testid="note-content">
          {JSON.stringify(noteContent(draft))}
        </div>
      )
    }

    return (
      <>
        <textarea
          data-slate-editor="true"
          aria-label="Note content"
          value={draft}
          onChange={(event) => {
            const nextDraft = event.currentTarget.value
            setDraft(nextDraft)
            onValueChange(noteContent(nextDraft))
          }}
          readOnly={readOnly}
        />
        {initialValue.some(
          (node) =>
            typeof node === "object" &&
            node !== null &&
            "type" in node &&
            node.type === "img" &&
            "imageId" in node
        ) ? (
          <button
            type="button"
            onClick={() => onValueChange(noteContent(""))}
          >
            Remove saved image
          </button>
        ) : null}
        <button
          type="button"
          onClick={() =>
            startPendingImagePaste({ pendingImagePastesRef, onValueChange })
          }
        >
          Start pending image paste
        </button>
        {imageUploadErrorIndex !== null &&
        imageUploadErrorIndex !== undefined ? (
          <div role="alert">Failed upload image {imageUploadErrorIndex}</div>
        ) : null}
        {!readOnly &&
        imageUploadErrorIndex !== null &&
        imageUploadErrorIndex !== undefined ? (
          <button type="button" onClick={onRetryImageUpload}>
            Retry failed image save
          </button>
        ) : null}
      </>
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
  getNote.mockReset()
  getNotes.mockReset()
  getToken.mockReset().mockResolvedValue("clerk-token")
  updateContent.mockReset()
  updateNote.mockReset()
  startPendingImagePaste.mockReset()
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
    updateContent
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
    expect(updateContent).toHaveBeenCalledExactlyOnceWith(
      summary.id,
      content,
      "en",
      expect.any(Object)
    )

    await user.click(screen.getByRole("button", { name: en.common.save }))

    expect(await screen.findByText(en.personalNotes.saved)).toBeInTheDocument()
    expect(updateContent).toHaveBeenCalledTimes(2)
    expect(updateNote).not.toHaveBeenCalled()
  }
)

it("keeps the last saved note when empty content is left", async () => {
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
  const editor = await screen.findByRole("textbox", { name: "Note content" })
  await user.clear(editor)
  await user.type(editor, "  \n")

  expect(screen.getByRole("button", { name: en.common.save })).toBeDisabled()
  await user.keyboard("{Escape}")
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  )
  await user.click(
    screen.getByRole("button", { name: en.personalNotes.trigger })
  )

  expect(
    await screen.findByRole("textbox", { name: "Note content" })
  ).toHaveValue("Private account note")
  expect(updateContent).not.toHaveBeenCalled()
})

it("allows a legacy empty saved note to be filled and updated", async () => {
  const legacyNote = { ...note, content: [] }
  const content = noteContent("Filled legacy note")
  getNotes.mockResolvedValue({
    content: [summary],
    number: 0,
    numberOfElements: 1,
    totalElements: 1,
    totalPages: 1,
    empty: false,
    last: true,
  })
  getNote.mockResolvedValue(legacyNote)
  updateContent.mockResolvedValueOnce({
    success: true,
    data: { ...legacyNote, content },
  })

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
  const editor = await screen.findByRole("textbox", { name: "Note content" })
  expect(editor).toHaveValue("")
  expect(screen.getByRole("button", { name: en.common.save })).toBeDisabled()

  await user.type(editor, "Filled legacy note")
  await user.click(screen.getByRole("button", { name: en.common.save }))

  expect(await screen.findByText(en.personalNotes.saved)).toBeInTheDocument()
  expect(updateContent).toHaveBeenCalledExactlyOnceWith(
    summary.id,
    content,
    "en",
    expect.any(Object)
  )
})

it("keeps the last saved image when an image-only note is emptied and left", async () => {
  const imageOnlyNote = {
    ...note,
    content: [
      {
        type: "img",
        imageId: 84,
        url: "/api/personal-notes/images/84",
        children: [{ text: "" }],
      },
    ] as unknown as Value,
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
  getNote.mockResolvedValue(imageOnlyNote)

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
  await user.click(
    await screen.findByRole("button", { name: "Remove saved image" })
  )
  expect(screen.getByRole("button", { name: en.common.save })).toBeDisabled()

  await user.keyboard("{Escape}")
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  expect(updateContent).not.toHaveBeenCalled()

  await user.click(
    screen.getByRole("button", { name: en.personalNotes.trigger })
  )
  expect(
    await screen.findByRole("button", { name: "Remove saved image" })
  ).toBeVisible()
  expect(screen.getByRole("button", { name: en.common.save })).toBeDisabled()
  expect(getNote).toHaveBeenCalledOnce()
  expect(updateContent).not.toHaveBeenCalled()
})

it.each(["success", "failure"] as const)(
  "waits for a pending image paste before submitting after a %s response",
  async (outcome) => {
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
    const pastedContent = [
      ...noteContent("Draft with pending image"),
      {
        type: "img",
        url: "data:image/png;base64,fixture",
        children: [{ text: "" }],
      },
    ] as unknown as Value
    let finishPaste = () => {}
    startPendingImagePaste.mockImplementation(
      ({
        pendingImagePastesRef,
        onValueChange,
      }: {
        pendingImagePastesRef: { current: Set<Promise<void>> }
        onValueChange?: (value: Value) => void
      }) => {
        let resolvePaste = () => {}
        const paste = new Promise<void>((resolve) => {
          resolvePaste = resolve
        })
        pendingImagePastesRef.current.add(paste)
        void paste.then(
          () => pendingImagePastesRef.current.delete(paste),
          () => pendingImagePastesRef.current.delete(paste)
        )
        finishPaste = () => {
          onValueChange?.(pastedContent)
          resolvePaste()
        }
      }
    )
    updateContent
      .mockResolvedValueOnce(
        outcome === "success"
          ? { success: true, data: { ...note, content: pastedContent } }
          : {
              success: false,
              error: "Backend text is not shown",
              imageIndex: 0,
            }
      )
      .mockResolvedValueOnce({
        success: true,
        data: { ...note, content: pastedContent },
      })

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
    const editor = await screen.findByRole("textbox", { name: "Note content" })
    await user.clear(editor)
    await user.type(editor, "Draft with pending image")
    await user.click(
      screen.getByRole("button", { name: "Start pending image paste" })
    )
    await user.click(screen.getByRole("button", { name: en.common.save }))

    expect(updateContent).not.toHaveBeenCalled()
    await act(async () => finishPaste())
    await waitFor(() =>
      expect(updateContent).toHaveBeenCalledExactlyOnceWith(
        summary.id,
        pastedContent,
        "en",
        expect.any(Object)
      )
    )

    if (outcome === "failure") {
      expect(await screen.findByText("Failed upload image 0")).toBeVisible()
      expect(screen.getByRole("textbox", { name: "Note content" })).toHaveValue(
        "Draft with pending image"
      )
      await user.click(screen.getByRole("button", { name: en.common.save }))
      expect(await screen.findByText(en.personalNotes.saved)).toBeVisible()
      expect(updateContent).toHaveBeenCalledTimes(2)
      expect(updateContent.mock.calls[1][1]).toEqual(pastedContent)
    } else {
      expect(await screen.findByText(en.personalNotes.saved)).toBeVisible()
      expect(updateContent).toHaveBeenCalledOnce()
    }
  }
)

it.each([
  {
    shortcut: "Ctrl+S",
    keyboardInput: "{Control>}s{/Control}",
    title: "Renamed while open",
  },
  { shortcut: "Cmd+S", keyboardInput: "{Meta>}s{/Meta}", title: null },
])(
  "uses the same content update for $shortcut and keeps the current title",
  async ({ keyboardInput, title }) => {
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
    const draft = "Saved with keyboard"
    const content = noteContent(draft)
    updateContent.mockResolvedValueOnce({
      success: true,
      data: { ...note, title, content },
    })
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
    const editor = await screen.findByRole("textbox", { name: "Note content" })
    await user.clear(editor)
    await user.type(editor, draft)
    await user.keyboard(keyboardInput)

    await waitFor(() => expect(updateContent).toHaveBeenCalledOnce())
    expect(updateContent).toHaveBeenCalledWith(
      summary.id,
      content,
      "en",
      expect.any(Object)
    )
    expect(await screen.findByText(en.personalNotes.saved)).toBeInTheDocument()
    expect(
      screen.getByRole("button", {
        name: title ?? en.personalNotes.untitled,
      })
    ).toHaveAttribute("aria-current", "true")
  }
)

it("keeps the failed image marked through text edits and restores editor focus after a failed retry", async () => {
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
  const content = noteContent("Draft with a failed image")
  updateContent
    .mockResolvedValueOnce({
      success: false,
      error: "Backend text is not shown",
      imageIndex: 1,
    })
    .mockResolvedValueOnce({
      success: false,
      error: "Backend text is not shown",
      imageIndex: 1,
    })
    .mockResolvedValueOnce({ success: true, data: { ...note, content } })

  const user = userEvent.setup()
  render(
    <LocalizationProvider locale="en" dictionary={en}>
      <PermissionProvider
        permissions={["personal-note:read", "personal-note:update"]}
      >
        <PersonalNotesQuickSheet apiBaseUrl="https://api.example.test" />
      </PermissionProvider>
    </LocalizationProvider>
  )

  await user.click(
    screen.getByRole("button", { name: en.personalNotes.trigger })
  )
  const editor = await screen.findByRole("textbox", { name: "Note content" })
  await user.clear(editor)
  await user.type(editor, "Draft with a failed image")
  await user.click(screen.getByRole("button", { name: en.common.save }))

  expect(await screen.findByText("Failed upload image 1")).toBeVisible()
  expect(screen.getByRole("textbox", { name: "Note content" })).toHaveValue(
    "Draft with a failed image"
  )
  expect(screen.getByRole("alert")).toHaveTextContent("Failed upload image 1")
  expect(screen.queryByText(en.personalNotes.saveError)).not.toBeInTheDocument()

  await user.type(
    screen.getByRole("textbox", { name: "Note content" }),
    " revised"
  )
  expect(screen.getByText("Failed upload image 1")).toBeVisible()

  await user.click(
    screen.getByRole("button", { name: "Retry failed image save" })
  )
  expect(await screen.findByText("Failed upload image 1")).toBeVisible()
  expect(screen.getByRole("textbox", { name: "Note content" })).toHaveFocus()

  await user.click(
    screen.getByRole("button", { name: "Retry failed image save" })
  )
  expect(await screen.findByText(en.personalNotes.saved)).toBeInTheDocument()
  expect(updateContent).toHaveBeenCalledTimes(3)
  expect(updateContent.mock.calls[1][1]).toEqual(
    noteContent("Draft with a failed image revised")
  )
})

it("requests a signapse Clerk token when saving a stored note", async () => {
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
  updateContent.mockImplementation(async (_id, _content, _locale, options) => {
    await options.getToken()
    return { success: false, error: "not shown" }
  })

  const user = userEvent.setup()
  render(
    <LocalizationProvider locale="en" dictionary={en}>
      <PermissionProvider
        permissions={["personal-note:read", "personal-note:update"]}
      >
        <PersonalNotesQuickSheet apiBaseUrl="https://api.example.test" />
      </PermissionProvider>
    </LocalizationProvider>
  )

  await user.click(
    screen.getByRole("button", { name: en.personalNotes.trigger })
  )
  const editor = await screen.findByRole("textbox", { name: "Note content" })
  await user.clear(editor)
  await user.type(editor, "Updated through direct API")
  await user.click(screen.getByRole("button", { name: en.common.save }))

  await waitFor(() => expect(getToken).toHaveBeenCalledOnce())
  expect(getToken).toHaveBeenCalledWith({ template: "signapse" })
  expect(screen.getByRole("alert")).toHaveTextContent(
    en.personalNotes.saveError
  )
})

it("keeps unsupported note versions read-only", async () => {
  const unsupportedNote = { ...note, contentSchemaVersion: 2 }
  getNotes.mockResolvedValue({
    content: [{ ...summary, contentSchemaVersion: 2 }],
    number: 0,
    numberOfElements: 1,
    totalElements: 1,
    totalPages: 1,
    empty: false,
    last: true,
  })
  getNote.mockResolvedValue(unsupportedNote)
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
  expect(screen.queryByRole("button", { name: en.common.save })).toBeNull()
  expect(updateContent).not.toHaveBeenCalled()
})

it("keeps the draft when an update conflict blocks leaving Notes", async () => {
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
  updateContent.mockResolvedValue({
    success: false,
    error: en.personalNotes.unsupportedSaveError,
    unsupportedVersion: true,
  })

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
  const editor = await screen.findByRole("textbox", { name: "Note content" })
  const draft = "Keep this draft after a version conflict"
  const content = noteContent(draft)
  await user.clear(editor)
  await user.type(editor, draft)
  await user.click(screen.getByRole("button", { name: en.common.save }))

  expect(await screen.findByRole("alert")).toHaveTextContent(
    en.personalNotes.unsupportedSaveError
  )
  expect(screen.getByTestId("note-content")).toHaveTextContent(draft)
  expect(screen.getByTestId("note-content")).toHaveAttribute(
    "data-readonly",
    "true"
  )

  await user.keyboard("{Escape}")

  await waitFor(() => expect(updateContent).toHaveBeenCalledTimes(2))
  expect(
    screen.getByRole("dialog", { name: en.personalNotes.trigger })
  ).toBeVisible()
  expect(screen.getByTestId("note-content")).toHaveTextContent(draft)
  expect(screen.getByTestId("note-content")).toHaveAttribute(
    "data-readonly",
    "true"
  )
  expect(
    screen.getByRole("button", { name: summary.title! })
  ).toHaveAttribute("aria-current", "true")
  expect(getNote).toHaveBeenCalledOnce()
  expect(screen.queryByText(en.personalNotes.saved)).not.toBeInTheDocument()
  expect(updateContent).toHaveBeenNthCalledWith(
    1,
    summary.id,
    content,
    "en",
    expect.any(Object)
  )
  expect(updateContent).toHaveBeenNthCalledWith(
    2,
    summary.id,
    content,
    "en",
    expect.any(Object)
  )
})
