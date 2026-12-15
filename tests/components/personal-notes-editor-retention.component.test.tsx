// @vitest-environment jsdom

import { act, cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { Value } from "platejs"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const { createNoteDirect, getNotes, getToken, updateTitle } = vi.hoisted(() => ({
  createNoteDirect: vi.fn(),
  getNotes: vi.fn(),
  getToken: vi.fn(),
  updateTitle: vi.fn(),
}))

vi.mock("@/app/api/personal-notes/action", () => ({
  deletePersonalNote: vi.fn(),
  getPersonalNote: vi.fn(),
  getPersonalNotes: getNotes,
  updatePersonalNoteTitle: updateTitle,
}))
vi.mock("@clerk/nextjs", () => ({
  useAuth: () => ({ getToken }),
}))
vi.mock("@/components/editor/editor-kit", async () => {
  const { ImagePlugin } = await import("@platejs/media/react")
  const { BasicBlocksKit } =
    await import("@/components/editor/plugins/basic-blocks-kit")
  const { createPlatePlugin, useEditorRef } = await import("platejs/react")
  const React = await import("react")
  function InsertDraftButton() {
    const editor = useEditorRef()
    return React.createElement(
      "button",
      {
        type: "button",
        onClick: () => {
          editor.tf.select([0, 0])
          editor.tf.insertText("Draft stays in Plate")
        },
      },
      "Insert test draft"
    )
  }
  const testDriver = createPlatePlugin({
    key: "test-driver",
    render: { beforeEditable: () => React.createElement(InsertDraftButton) },
  })
  return { EditorKit: [...BasicBlocksKit, ImagePlugin, testDriver] }
})
vi.mock("@/app/lib/personal-notes/create", async () => {
  const actual = await vi.importActual<
    typeof import("@/app/lib/personal-notes/create")
  >("@/app/lib/personal-notes/create")
  return { ...actual, createPersonalNoteDirect: createNoteDirect }
})

import { en } from "@/app/lib/i18n/dictionaries/en"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import type { PersonalNoteResponse } from "@/app/lib/personal-notes/definitions"
import { PermissionProvider } from "@/components/permission-provider"
import { PersonalNotesQuickSheet } from "@/components/personal-notes-quick-sheet"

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

const created: PersonalNoteResponse = {
  id: 42,
  title: null,
  content: noteContent("Draft stays in Plate"),
  contentSchemaVersion: 1,
  createdDate: "2026-12-15T00:00:00Z",
  lastModifiedDate: "2026-12-15T00:00:00Z",
}

beforeEach(() => {
  createNoteDirect.mockReset()
  updateTitle.mockReset()
  getNotes.mockReset().mockResolvedValue({
    content: [],
    number: 0,
    numberOfElements: 0,
    totalElements: 0,
    totalPages: 0,
    empty: true,
    last: true,
  })
  getToken.mockReset().mockResolvedValue("fixture-user-token")
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it("keeps the real Plate draft visible through create failure and retry", async () => {
  let finishFirstCreate!: (result: unknown) => void
  createNoteDirect
    .mockImplementationOnce(
      () => new Promise((resolve) => (finishFirstCreate = resolve))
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
  await screen.findByRole("button", { name: en.common.save })

  const editor = document.querySelector<HTMLElement>('[contenteditable="true"]')
  expect(editor).not.toBeNull()
  await user.click(screen.getByRole("button", { name: "Insert test draft" }))
  const saveButton = screen.getByRole("button", { name: en.common.save })
  await waitFor(() => expect(saveButton).toBeEnabled())
  await user.click(screen.getByRole("button", { name: en.common.save }))

  await waitFor(() => expect(createNoteDirect).toHaveBeenCalledOnce())
  const firstRequest = createNoteDirect.mock.calls[0]?.[0] as FormData
  expect(firstRequest.getAll("images")).toHaveLength(0)
  expect(
    JSON.parse(await readBlobText(firstRequest.get("request") as Blob)).content
  ).toEqual(noteContent("Draft stays in Plate"))
  expect(
    document.querySelector('[data-slate-editor="true"]')?.textContent
  ).toContain("Draft stays in Plate")

  await act(async () => {
    finishFirstCreate({ success: false, reason: "network" })
  })
  expect(await screen.findByRole("alert")).toHaveTextContent(
    en.personalNotes.createError
  )
  expect(
    document.querySelector('[data-slate-editor="true"]')?.textContent
  ).toContain("Draft stays in Plate")

  await user.click(screen.getByRole("button", { name: en.common.save }))
  await waitFor(() => expect(createNoteDirect).toHaveBeenCalledTimes(2))
  await screen.findByText(en.personalNotes.untitled)
  expect(document.querySelector('[data-slate-editor="true"]')).toHaveAttribute(
    "contenteditable",
    "false"
  )
  expect(
    document.querySelector('[data-slate-editor="true"]')?.textContent
  ).toContain("Draft stays in Plate")
})

it("keeps a created note read-only without update permission and allows switching to a new draft", async () => {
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
  await screen.findByRole("button", { name: en.common.save })
  await user.click(screen.getByRole("button", { name: "Insert test draft" }))
  await user.click(screen.getByRole("button", { name: en.common.save }))

  await screen.findByText(en.personalNotes.untitled)
  expect(createNoteDirect).toHaveBeenCalledOnce()
  expect(document.querySelector('[data-slate-editor="true"]')).toHaveAttribute(
    "contenteditable",
    "false"
  )
  expect(screen.queryByRole("button", { name: en.common.save })).toBeNull()
  expect(updateTitle).not.toHaveBeenCalled()

  await user.click(
    screen.getByRole("button", { name: en.personalNotes.draftLabel })
  )
  await waitFor(() =>
    expect(document.querySelector('[contenteditable="true"]')).not.toBeNull()
  )
  expect(updateTitle).not.toHaveBeenCalled()

  await user.keyboard("{Escape}")
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  expect(updateTitle).not.toHaveBeenCalled()
})
