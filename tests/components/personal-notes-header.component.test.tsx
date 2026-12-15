// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { Value } from "platejs"
import * as React from "react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const {
  createNoteDirect,
  deleteNote,
  getNote,
  getNotes,
  updateNote,
  getToken,
} = vi.hoisted(() => ({
  createNoteDirect: vi.fn(),
  deleteNote: vi.fn(),
  getNote: vi.fn(),
  getNotes: vi.fn(),
  updateNote: vi.fn(),
  getToken: vi.fn(),
}))
vi.mock("@/app/api/personal-notes/action", () => ({
  deletePersonalNote: deleteNote,
  getPersonalNote: getNote,
  getPersonalNotes: getNotes,
  updatePersonalNote: updateNote,
}))
vi.mock("@clerk/nextjs", () => ({
  useAuth: () => ({ getToken }),
}))
vi.mock("@/app/lib/personal-notes/create", async () => {
  const actual = await vi.importActual<
    typeof import("@/app/lib/personal-notes/create")
  >("@/app/lib/personal-notes/create")
  return { ...actual, createPersonalNoteDirect: createNoteDirect }
})
vi.mock("@/components/editor/plate-editor", () => ({
  PlateEditor: ({
    initialValue,
    imageUpload,
    onValueChange,
  }: {
    initialValue: Value
    imageUpload?: (dataUrl: ArrayBuffer | string) => Promise<string>
    onValueChange?: (value: Value) => void
  }) => {
    const [value, setValue] = React.useState(initialValue)
    if (!onValueChange) {
      return (
        <div data-testid="note-content">{JSON.stringify(initialValue)}</div>
      )
    }

    const text = value
      .flatMap((node) => node.children)
      .find((child) => "text" in child)?.text
    const imageNodes = value
      .flatMap((node) => node.children)
      .filter((child) => "type" in child && child.type === "img")
    const update = (next: Value) => {
      setValue(next)
      onValueChange(next)
    }
    const insertPastedImage = async (dataUrl: ArrayBuffer | string) => {
      if (!imageUpload) return
      const url = await imageUpload(dataUrl)
      update([
        {
          type: "p",
          children: [
            { text: String(text ?? "") },
            ...imageNodes,
            { type: "img", url, children: [{ text: "" }] },
          ],
        },
      ])
    }

    return (
      <div
        onPaste={(event) => {
          const file = event.clipboardData.files[0]
          if (!file || !imageUpload) return

          const reader = new FileReader()
          reader.addEventListener("load", () => {
            if (reader.result) void insertPastedImage(reader.result)
          })
          reader.readAsDataURL(file)
        }}
      >
        <textarea
          aria-label="Note content"
          value={String(text ?? "")}
          onChange={(event) =>
            update([
              {
                type: "p",
                children: [{ text: event.currentTarget.value }, ...imageNodes],
              },
            ])
          }
        />
        {imageUpload ? (
          <div>
            <output aria-label="Pasted image count">{imageNodes.length}</output>
            <button
              type="button"
              onClick={() =>
                void insertPastedImage("data:image/png;base64,YQ==")
              }
            >
              Paste image
            </button>
            {imageNodes.length ? (
              <button
                type="button"
                onClick={() =>
                  update([
                    {
                      type: "p",
                      children: [
                        { text: String(text ?? "") },
                        ...imageNodes.slice(0, -1),
                      ],
                    },
                  ])
                }
              >
                Remove last image
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    )
  },
}))

import { en } from "@/app/lib/i18n/dictionaries/en"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { CURRENT_WORKSPACE_CHANGED_EVENT } from "@/app/lib/workspaces/events"
import { PERSONAL_NOTE_IMAGE_MAX_PIXELS } from "@/app/lib/personal-notes/definitions"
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

function readBlobText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsText(blob)
  })
}

const note: PersonalNoteResponse = {
  ...summary,
  content: noteContent("Private account note"),
}

beforeEach(() => {
  createNoteDirect.mockReset()
  deleteNote.mockReset()
  getNote.mockReset()
  getNotes.mockReset()
  updateNote.mockReset()
  getToken.mockReset().mockResolvedValue("fixture-user-token")
  let imageUrl = 0
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: vi.fn(() => `blob:fixture-${++imageUrl}`),
  })
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: vi.fn(),
  })
  Object.defineProperty(HTMLImageElement.prototype, "decode", {
    configurable: true,
    value: vi.fn().mockResolvedValue(undefined),
  })
  Object.defineProperty(HTMLImageElement.prototype, "naturalWidth", {
    configurable: true,
    get: () => 100,
  })
  Object.defineProperty(HTMLImageElement.prototype, "naturalHeight", {
    configurable: true,
    get: () => 100,
  })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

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

  expect(createNoteDirect).not.toHaveBeenCalled()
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
  createNoteDirect.mockResolvedValue({ success: true, data: created })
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

  await screen.findByText(en.personalNotes.untitled)
  expect(screen.getByTestId("note-content")).toHaveTextContent("A saved body")
  expect(createNoteDirect).toHaveBeenCalledOnce()
  const formData = createNoteDirect.mock.calls[0]?.[0] as FormData
  expect(
    JSON.parse(await readBlobText(formData.get("request") as Blob))
  ).toEqual({
    title: null,
    content: noteContent("A saved body"),
    contentSchemaVersion: 1,
  })
  expect(
    screen.getByRole("button", { name: en.personalNotes.untitled })
  ).toBeVisible()
})

it("waits for a paste in progress before creating and retains it for retry", async () => {
  const created: PersonalNoteResponse = {
    ...note,
    id: 42,
    title: null,
    content: [
      {
        type: "p",
        children: [
          { text: "Draft before paste" },
          { type: "img", imageId: 90, children: [{ text: "" }] },
        ],
      },
    ],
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

  let resolveBlob!: (blob: Blob) => void
  const blob = new Promise<Blob>((resolve) => {
    resolveBlob = resolve
  })
  const fetchImage = vi.fn(async () => ({ blob: async () => blob }))
  vi.stubGlobal("fetch", fetchImage)
  let finishFileRead!: () => void
  vi.spyOn(FileReader.prototype, "readAsDataURL").mockImplementation(function (
    this: FileReader
  ) {
    finishFileRead = () => {
      Object.defineProperty(this, "result", {
        configurable: true,
        value: "data:image/png;base64,YQ==",
      })
      this.dispatchEvent(new Event("load"))
    }
  })

  let finishCreate!: (result: unknown) => void
  createNoteDirect
    .mockImplementationOnce(
      () => new Promise((resolve) => (finishCreate = resolve))
    )
    .mockResolvedValueOnce({ success: true, data: created })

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
  await user.type(editor, "Draft before paste")
  const pasteEvent = new Event("paste", { bubbles: true, cancelable: true })
  Object.defineProperty(pasteEvent, "clipboardData", {
    value: {
      files: [new File(["image"], "pasted.png", { type: "image/png" })],
    },
  })
  fireEvent(editor, pasteEvent)
  await user.click(screen.getByRole("button", { name: en.common.save }))
  await act(async () => {
    await Promise.resolve()
  })

  expect(createNoteDirect).not.toHaveBeenCalled()
  expect(fetchImage).not.toHaveBeenCalled()

  await act(async () => finishFileRead())
  await waitFor(() => expect(fetchImage).toHaveBeenCalledOnce())
  expect(createNoteDirect).not.toHaveBeenCalled()

  await act(async () => {
    resolveBlob(new Blob(["image"], { type: "image/png" }))
  })
  await waitFor(() => expect(createNoteDirect).toHaveBeenCalledOnce())

  const firstRequest = createNoteDirect.mock.calls[0]?.[0] as FormData
  expect(firstRequest.getAll("images")).toHaveLength(1)
  expect(
    JSON.parse(await readBlobText(firstRequest.get("request") as Blob))
      .content[0].children.filter(
        (child: { type?: string }) => child.type === "img"
      )
      .map((image: { imageIndex: number }) => image.imageIndex)
  ).toEqual([0])
  expect(screen.queryByRole("textbox", { name: "Note content" })).toBeNull()

  await act(async () => {
    finishCreate({ success: false, reason: "upload", imageIndex: 0 })
  })
  expect(await screen.findByRole("alert")).toHaveTextContent(
    en.personalNotes.imageUploadFailedForImage.replaceAll("{index}", "1")
  )
  expect(await screen.findByLabelText("Pasted image count")).toHaveTextContent(
    "1"
  )
  expect(screen.getByRole("textbox", { name: "Note content" })).toHaveValue(
    "Draft before paste"
  )

  await user.click(screen.getByRole("button", { name: en.common.save }))
  await screen.findByText(en.personalNotes.untitled)
  const retryRequest = createNoteDirect.mock.calls[1]?.[0] as FormData
  expect(retryRequest.getAll("images")).toHaveLength(1)
  expect(
    JSON.parse(await readBlobText(retryRequest.get("request") as Blob))
      .content[0].children.filter(
        (child: { type?: string }) => child.type === "img"
      )
      .map((image: { imageIndex: number }) => image.imageIndex)
  ).toEqual([0])
})

it("identifies an image-indexed upload failure and renumbers a removed image on retry", async () => {
  const created: PersonalNoteResponse = {
    ...note,
    id: 42,
    title: null,
    content: [
      {
        type: "p",
        children: [
          { text: "Draft with images" },
          { type: "img", imageId: 90, children: [{ text: "" }] },
        ],
      },
    ],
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
  createNoteDirect
    .mockResolvedValueOnce({
      success: false,
      reason: "upload",
      imageIndex: 1,
    })
    .mockResolvedValueOnce({ success: true, data: created })
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      blob: async () => new Blob(["image"], { type: "image/png" }),
    }))
  )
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
  await user.type(editor, "Draft with images")
  await user.click(screen.getByRole("button", { name: "Paste image" }))
  await waitFor(() =>
    expect(screen.getByLabelText("Pasted image count")).toHaveTextContent("1")
  )
  await user.click(screen.getByRole("button", { name: "Paste image" }))
  await waitFor(() =>
    expect(screen.getByLabelText("Pasted image count")).toHaveTextContent("2")
  )
  await user.click(screen.getByRole("button", { name: en.common.save }))

  expect(await screen.findByRole("alert")).toHaveTextContent(
    en.personalNotes.imageUploadFailedForImage.replaceAll("{index}", "2")
  )
  expect(editor).toHaveValue("Draft with images")
  const firstRequest = createNoteDirect.mock.calls[0]?.[0] as FormData
  expect(firstRequest.getAll("images")).toHaveLength(2)
  expect(
    JSON.parse(await readBlobText(firstRequest.get("request") as Blob))
      .content[0].children.filter(
        (child: { type?: string }) => child.type === "img"
      )
      .map((image: { imageIndex: number }) => image.imageIndex)
  ).toEqual([0, 1])

  await user.click(screen.getByRole("button", { name: "Remove last image" }))
  await user.click(screen.getByRole("button", { name: en.common.save }))
  await screen.findByText(en.personalNotes.untitled)
  const retryRequest = createNoteDirect.mock.calls[1]?.[0] as FormData
  expect(retryRequest.getAll("images")).toHaveLength(1)
  expect(
    JSON.parse(await readBlobText(retryRequest.get("request") as Blob))
      .content[0].children.filter(
        (child: { type?: string }) => child.type === "img"
      )
      .map((image: { imageIndex: number }) => image.imageIndex)
  ).toEqual([0])
})

it.each([
  [5000, 5000, true],
  [5001, 5000, false],
])(
  "accepts exactly 25 megapixels and rejects larger pasted images (%s×%s)",
  async (width, height, expectedValid) => {
    getNotes.mockResolvedValue({
      content: [],
      number: 0,
      numberOfElements: 0,
      totalElements: 0,
      totalPages: 0,
      empty: true,
      last: true,
    })
    createNoteDirect.mockResolvedValue({ success: true, data: note })
    Object.defineProperty(HTMLImageElement.prototype, "naturalWidth", {
      configurable: true,
      get: () => width,
    })
    Object.defineProperty(HTMLImageElement.prototype, "naturalHeight", {
      configurable: true,
      get: () => height,
    })
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        blob: async () => new Blob(["image"], { type: "image/png" }),
      }))
    )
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
    await user.type(editor, "Pixel-boundary draft")
    await user.click(screen.getByRole("button", { name: "Paste image" }))
    await waitFor(() =>
      expect(screen.getByLabelText("Pasted image count")).toHaveTextContent("1")
    )
    await user.click(screen.getByRole("button", { name: en.common.save }))

    expect(width * height <= PERSONAL_NOTE_IMAGE_MAX_PIXELS).toBe(expectedValid)
    expect(createNoteDirect).toHaveBeenCalledTimes(expectedValid ? 1 : 0)
    if (!expectedValid) {
      expect(await screen.findByRole("alert")).toHaveTextContent(
        en.personalNotes.imageInvalid.replace("{index}", "1")
      )
      expect(editor).toHaveValue("Pixel-boundary draft")
    } else {
      expect(
        await screen.findByText(note.title ?? en.personalNotes.untitled)
      ).toBeInTheDocument()
    }
  }
)

it("keeps a new draft and reports forbidden creation without success", async () => {
  getNotes.mockResolvedValue({
    content: [],
    number: 0,
    numberOfElements: 0,
    totalElements: 0,
    totalPages: 0,
    empty: true,
    last: true,
  })
  createNoteDirect.mockResolvedValue({ success: false, reason: "forbidden" })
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
  await user.type(editor, "Keep this draft")
  await user.click(screen.getByRole("button", { name: en.common.save }))

  expect(await screen.findByRole("alert")).toHaveTextContent(
    en.personalNotes.permissionError
  )
  expect(editor).toHaveValue("Keep this draft")
  expect(screen.queryByText(en.personalNotes.saved)).toBeNull()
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

it("opens a legacy note with empty-array content and closes without saving", async () => {
  getNotes.mockResolvedValue({
    content: [summary],
    number: 0,
    numberOfElements: 1,
    totalElements: 1,
    totalPages: 1,
    empty: false,
    last: true,
  })
  getNote.mockResolvedValue({ ...note, content: [] })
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
  await user.click(screen.getByRole("button", { name: "Account research" }))

  const editor = await screen.findByRole("textbox", { name: "Note content" })
  expect(editor).toHaveValue("")

  await user.keyboard("{Escape}")
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())

  expect(createNoteDirect).not.toHaveBeenCalled()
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
