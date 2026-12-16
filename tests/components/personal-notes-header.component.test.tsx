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
import { useState } from "react"
import type { Value } from "platejs"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const {
  getNote,
  getNotes,
  getToken,
  updateContent,
  updateTitle,
  startPendingImagePaste,
} = vi.hoisted(() => ({
    getNote: vi.fn(),
    getNotes: vi.fn(),
    getToken: vi.fn(),
    updateContent: vi.fn(),
    updateTitle: vi.fn(),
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
  updatePersonalNoteTitle: updateTitle,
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
import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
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

function renderSavedNotes(
  permissions = ["personal-note:read", "personal-note:update"],
  locale: "en" | "vi" = "en"
) {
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
  const dictionary = locale === "vi" ? viDictionary : en
  render(
    <LocalizationProvider locale={locale} dictionary={dictionary}>
      <PermissionProvider permissions={permissions}>
        <PersonalNotesQuickSheet />
      </PermissionProvider>
    </LocalizationProvider>
  )
  return user
}

async function openRenameDialog(
  user: ReturnType<typeof userEvent.setup>,
  title = summary.title!,
  locale: "en" | "vi" = "en"
) {
  const dictionary = locale === "vi" ? viDictionary : en
  await user.click(
    screen.getByRole("button", {
      name: dictionary.personalNotes.actionsLabel.replace("{title}", title),
    })
  )
  await user.click(
    await screen.findByRole("menuitem", {
      name: dictionary.personalNotes.rename,
    })
  )
  return screen.findByRole("dialog", {
    name: dictionary.personalNotes.renameTitle,
  })
}

beforeEach(() => {
  vi.stubGlobal("PointerEvent", MouseEvent)
  getNote.mockReset()
  getNotes.mockReset()
  getToken.mockReset().mockResolvedValue("clerk-token")
  updateContent.mockReset()
  updateTitle.mockReset()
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
    expect(updateTitle).not.toHaveBeenCalled()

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
    expect(updateTitle).not.toHaveBeenCalled()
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

it("renames and clears titles separately from subsequent body saves", async () => {
  const renamed = { ...note, title: "Research title" }
  const renamedWithoutTimestamps = {
    id: renamed.id,
    title: renamed.title,
    content: renamed.content,
    contentSchemaVersion: renamed.contentSchemaVersion,
  }
  const contentAfterRename = noteContent("Body after rename")
  const cleared = { ...renamed, title: null, content: contentAfterRename }
  const contentAfterClear = noteContent("Body after clearing the title")
  updateTitle
    .mockResolvedValueOnce({
      success: true,
      data: renamedWithoutTimestamps,
    })
    .mockResolvedValueOnce({ success: true, data: cleared })
  updateContent
    .mockResolvedValueOnce({
      success: true,
      data: { ...renamed, content: contentAfterRename },
    })
    .mockResolvedValueOnce({
      success: true,
      data: { ...cleared, content: contentAfterClear },
    })

  const user = renderSavedNotes()
  await user.click(
    screen.getByRole("button", { name: en.personalNotes.trigger })
  )
  let editor = await screen.findByRole("textbox", { name: "Note content" })

  let dialog = await openRenameDialog(user)
  let titleInput = within(dialog).getByRole("textbox", {
    name: en.personalNotes.titleLabel,
  })
  await user.clear(titleInput)
  await user.type(titleInput, "  Research title  ")
  await user.click(
    within(dialog).getByRole("button", { name: en.common.save })
  )

  await waitFor(() =>
    expect(updateTitle).toHaveBeenNthCalledWith(1, summary.id, {
      title: "Research title",
    })
  )
  expect(
    screen.getByRole("button", { name: "Research title" })
  ).toBeVisible()
  expect(editor).toHaveValue("Private account note")

  await user.clear(editor)
  await user.type(editor, "Body after rename")
  await user.keyboard("{Control>}s{/Control}")
  await waitFor(() => expect(updateContent).toHaveBeenCalledTimes(1))
  expect(updateContent).toHaveBeenCalledWith(
    summary.id,
    contentAfterRename,
    "en",
    expect.any(Object)
  )
  expect(
    screen.getByRole("button", { name: "Research title" })
  ).toBeVisible()

  dialog = await openRenameDialog(user, "Research title")
  titleInput = within(dialog).getByRole("textbox", {
    name: en.personalNotes.titleLabel,
  })
  await user.clear(titleInput)
  await user.click(
    within(dialog).getByRole("button", { name: en.common.save })
  )

  await waitFor(() =>
    expect(updateTitle).toHaveBeenNthCalledWith(2, summary.id, { title: null })
  )
  expect(
    screen.getByRole("button", { name: en.personalNotes.untitled })
  ).toBeVisible()

  editor = screen.getByRole("textbox", { name: "Note content" })
  await user.clear(editor)
  await user.type(editor, "Body after clearing the title")
  await user.keyboard("{Control>}s{/Control}")
  await waitFor(() => expect(updateContent).toHaveBeenCalledTimes(2))
  expect(updateContent).toHaveBeenLastCalledWith(
    summary.id,
    contentAfterClear,
    "en",
    expect.any(Object)
  )
  expect(
    screen.getByRole("button", { name: en.personalNotes.untitled })
  ).toBeVisible()
})

it("keeps the title draft after a server conflict, retries, and supports keyboard focus", async () => {
  const saved = { ...note, title: "Recovered title" }
  updateTitle
    .mockResolvedValueOnce({
      success: false,
      error: "The note changed before its title could be saved.",
    })
    .mockResolvedValueOnce({ success: true, data: saved })

  const user = renderSavedNotes()
  await user.click(
    screen.getByRole("button", { name: en.personalNotes.trigger })
  )
  const actionTrigger = await screen.findByRole("button", {
    name: "Actions for Account research",
  })
  actionTrigger.focus()
  await user.keyboard("{Enter}")
  await user.keyboard("{Enter}")

  let dialog = await screen.findByRole("dialog", {
    name: en.personalNotes.renameTitle,
  })
  const titleInput = within(dialog).getByRole("textbox", {
    name: en.personalNotes.titleLabel,
  })
  await waitFor(() => expect(titleInput).toHaveFocus())
  await user.clear(titleInput)
  await user.type(titleInput, "Keep this draft")
  await user.click(
    within(dialog).getByRole("button", { name: en.common.save })
  )

  expect(
    await screen.findByText("The note changed before its title could be saved.")
  ).toBeVisible()
  await waitFor(() => expect(titleInput).toBeEnabled())
  expect(titleInput).toHaveValue("Keep this draft")
  expect(dialog).toBeVisible()

  await user.clear(titleInput)
  await user.type(titleInput, "Recovered title")
  await user.click(
    within(dialog).getByRole("button", { name: en.common.save })
  )
  expect(
    await screen.findByRole("button", { name: "Recovered title" })
  ).toBeVisible()
  expect(updateTitle).toHaveBeenCalledTimes(2)

  const cancelTrigger = screen.getByRole("button", {
    name: "Actions for Recovered title",
  })
  dialog = await openRenameDialog(user, "Recovered title")
  await user.clear(
    within(dialog).getByRole("textbox", {
      name: en.personalNotes.titleLabel,
    })
  )
  await user.type(
    within(dialog).getByRole("textbox", {
      name: en.personalNotes.titleLabel,
    }),
    "Discarded title"
  )
  await user.click(
    within(dialog).getByRole("button", { name: en.common.cancel })
  )

  await waitFor(() =>
    expect(
      screen.queryByRole("dialog", { name: en.personalNotes.renameTitle })
    ).not.toBeInTheDocument()
  )
  expect(cancelTrigger).toHaveFocus()
  expect(
    screen.getByRole("button", { name: "Recovered title" })
  ).toBeVisible()
  expect(updateTitle).toHaveBeenCalledTimes(2)
})

it("rejects more than 255 characters after trimming and accepts the 255-character boundary", async () => {
  const title = "x".repeat(255)
  updateTitle.mockResolvedValue({ success: true, data: { ...note, title } })
  const user = renderSavedNotes()
  await user.click(
    screen.getByRole("button", { name: en.personalNotes.trigger })
  )
  const dialog = await openRenameDialog(user)
  const titleInput = within(dialog).getByRole("textbox", {
    name: en.personalNotes.titleLabel,
  })
  await user.clear(titleInput)
  await user.type(titleInput, "x".repeat(256))
  await user.click(
    within(dialog).getByRole("button", { name: en.common.save })
  )

  expect(await screen.findByText(en.personalNotes.titleTooLong)).toBeVisible()
  expect(titleInput).toHaveValue("x".repeat(256))
  expect(titleInput).toHaveFocus()
  expect(titleInput).toHaveAttribute(
    "aria-describedby",
    "personal-note-title-error"
  )
  expect(within(dialog).getByRole("alert")).toHaveTextContent(
    en.personalNotes.titleTooLong
  )
  expect(dialog).toBeVisible()
  expect(updateTitle).not.toHaveBeenCalled()

  await user.clear(titleInput)
  await user.type(titleInput, `  ${title}  `)
  await user.click(
    within(dialog).getByRole("button", { name: en.common.save })
  )

  await waitFor(() =>
    expect(updateTitle).toHaveBeenCalledWith(summary.id, { title })
  )
  expect(
    await screen.findByRole("button", { name: title })
  ).toBeVisible()
})

it("does not show rename controls without update permission", async () => {
  const user = renderSavedNotes(["personal-note:read"])
  await user.click(
    screen.getByRole("button", { name: en.personalNotes.trigger })
  )

  expect(
    await screen.findByRole("button", { name: summary.title! })
  ).toBeVisible()
  expect(
    screen.queryByRole("button", { name: "Actions for Account research" })
  ).not.toBeInTheDocument()
})

it.each([
  { locale: "en" as const, dictionary: en },
  { locale: "vi" as const, dictionary: viDictionary },
])("localizes the rename dialog close name for $locale", async ({
  locale,
  dictionary,
}) => {
  const user = renderSavedNotes(undefined, locale)
  await user.click(
    screen.getByRole("button", { name: dictionary.personalNotes.trigger })
  )
  const dialog = await openRenameDialog(user, summary.title!, locale)

  expect(
    within(dialog).getByRole("button", { name: dictionary.common.close })
  ).toBeVisible()
})
