import { beforeEach, describe, expect, it, vi } from "vitest"
const { testDictionary } = vi.hoisted(() => ({
  testDictionary: {
    personalNotes: {
      updateError: "Note update failed",
      renameError: "Note rename failed",
      titleTooLong: "Title is too long",
      deleteError: "Note delete failed",
    },
  },
}))

vi.mock("@/app/api/auth/action", () => ({
  fetchAuthenticated: vi.fn(),
}))

vi.mock("@/app/lib/i18n/server", () => ({
  getServerDictionary: vi.fn(async () => testDictionary),
}))

import { fetchAuthenticated } from "@/app/api/auth/action"
import {
  deletePersonalNote,
  getPersonalNote,
  getPersonalNotes,
  updatePersonalNoteTitle,
} from "@/app/api/personal-notes/action"
import type { PersonalNoteMutationRequest } from "@/app/lib/personal-notes/definitions"

const noteContent: PersonalNoteMutationRequest["content"] = [
  { type: "p", children: [{ text: "Track gold" }] },
]

const noteResponse = {
  id: 3,
  title: "Gold thesis",
  content: noteContent,
  contentSchemaVersion: 1,
  createdDate: "2026-07-29T00:00:00.000Z",
  lastModifiedDate: "2026-07-29T00:00:00.000Z",
}

describe("Personal Notes actions", () => {
  beforeEach(() => {
    vi.mocked(fetchAuthenticated).mockReset()
  })

  it("reads lists and detail through the existing authenticated actions", async () => {
    vi.mocked(fetchAuthenticated).mockResolvedValue(noteResponse)

    await getPersonalNotes({
      page: 1,
      size: 20,
      sort: [{ field: "lastModifiedDate", direction: "desc" }],
    })
    expect(fetchAuthenticated).toHaveBeenCalledWith(
      "/me/notes?page=1&size=20&sort=lastModifiedDate%2Cdesc"
    )

    await getPersonalNote(3)
    expect(fetchAuthenticated).toHaveBeenCalledWith("/me/notes/3")
  })

  it("maps stored private image IDs to the authenticated image route on read", async () => {
    vi.mocked(fetchAuthenticated).mockResolvedValue({
      ...noteResponse,
      title: null,
      content: [
        {
          type: "p",
          children: [
            { text: "Image note" },
            { type: "img", imageId: 44, children: [{ text: "" }] },
          ],
        },
      ],
    })

    await expect(getPersonalNote(3)).resolves.toMatchObject({
      title: null,
      content: [
        {
          children: [{}, { imageId: 44, url: "/api/personal-notes/images/44" }],
        },
      ],
    })
  })

  it("updates only the saved title through its dedicated endpoint", async () => {
    const contentWithImage: PersonalNoteMutationRequest["content"] = [
      {
        type: "p",
        children: [
          { text: "Track gold" },
          { type: "img", imageId: 44, children: [{ text: "" }] },
        ],
      },
    ]
    vi.mocked(fetchAuthenticated).mockResolvedValue({
      ...noteResponse,
      title: "Gold thesis",
      content: contentWithImage,
    })

    await expect(
      updatePersonalNoteTitle(3, { title: "  Gold thesis  " })
    ).resolves.toMatchObject({
      success: true,
      data: {
        title: "Gold thesis",
        content: [
          {
            children: [
              { text: "Track gold" },
              {
                type: "img",
                imageId: 44,
                url: "/api/personal-notes/images/44",
              },
            ],
          },
        ],
      },
    })
    expect(fetchAuthenticated).toHaveBeenCalledWith("/me/notes/3/title", {
      method: "PUT",
      body: JSON.stringify({ title: "Gold thesis" }),
    })
  })

  it("accepts title update responses without optional timestamps", async () => {
    vi.mocked(fetchAuthenticated).mockResolvedValue({
      id: noteResponse.id,
      title: "Updated title",
      content: noteResponse.content,
      contentSchemaVersion: noteResponse.contentSchemaVersion,
    })

    const result = await updatePersonalNoteTitle(3, {
      title: "Updated title",
    })

    expect(result).toMatchObject({
      success: true,
      data: { id: 3, title: "Updated title" },
    })
    if (result.success) {
      expect(result.data).not.toHaveProperty("createdDate")
      expect(result.data).not.toHaveProperty("lastModifiedDate")
    }
  })

  it.each([
    0,
    -1,
    1.5,
    Number.MAX_SAFE_INTEGER + 1,
    Number.NaN,
    Number.POSITIVE_INFINITY,
  ])("rejects an invalid note ID (%s) without sending a request", async (id) => {
    await expect(
      updatePersonalNoteTitle(id, { title: "Gold thesis" })
    ).resolves.toEqual({ success: false, error: "Note rename failed" })
    expect(fetchAuthenticated).not.toHaveBeenCalled()
  })

  it.each([
    ["a missing nullable title", { ...noteResponse, title: undefined }],
    ["a different note ID", { ...noteResponse, id: 4 }],
  ])("rejects a successful response with %s", async (_reason, response) => {
    vi.mocked(fetchAuthenticated).mockResolvedValue(response as never)

    await expect(
      updatePersonalNoteTitle(3, { title: "Gold thesis" })
    ).resolves.toEqual({ success: false, error: "Note rename failed" })
  })

  it.each([null, "  \t  "])(
    "sends an explicit nullable title when clearing with %s",
    async (title) => {
      vi.mocked(fetchAuthenticated).mockResolvedValue({
        ...noteResponse,
        title: null,
      })

      await expect(
        updatePersonalNoteTitle(3, { title })
      ).resolves.toMatchObject({ success: true, data: { title: null } })
      expect(fetchAuthenticated).toHaveBeenCalledWith("/me/notes/3/title", {
        method: "PUT",
        body: JSON.stringify({ title: null }),
      })
    }
  )

  it("allows 255 characters after trimming and rejects longer titles", async () => {
    const maxTitle = "x".repeat(255)
    vi.mocked(fetchAuthenticated).mockResolvedValue({
      ...noteResponse,
      title: maxTitle,
    })

    await expect(
      updatePersonalNoteTitle(3, { title: ` ${maxTitle} ` })
    ).resolves.toMatchObject({ success: true, data: { title: maxTitle } })
    expect(fetchAuthenticated).toHaveBeenCalledWith("/me/notes/3/title", {
      method: "PUT",
      body: JSON.stringify({ title: maxTitle }),
    })

    vi.mocked(fetchAuthenticated).mockClear()
    await expect(
      updatePersonalNoteTitle(3, { title: "x".repeat(256) })
    ).resolves.toEqual({ success: false, error: "Title is too long" })
    expect(fetchAuthenticated).not.toHaveBeenCalled()
  })

  it("keeps the existing delete action and localizes rename errors", async () => {
    vi.mocked(fetchAuthenticated).mockResolvedValue(undefined)
    await expect(deletePersonalNote(3)).resolves.toEqual({
      success: true,
      data: undefined,
    })
    expect(fetchAuthenticated).toHaveBeenCalledWith("/me/notes/3", {
      method: "DELETE",
    })

    vi.mocked(fetchAuthenticated).mockRejectedValue(
      new Error("Notes backend down")
    )
    await expect(
      updatePersonalNoteTitle(3, { title: "Gold thesis" })
    ).resolves.toEqual({
      success: false,
      error: "Note rename failed",
    })
    expect(fetchAuthenticated).toHaveBeenCalledWith("/me/notes/3/title", {
      method: "PUT",
      body: JSON.stringify({ title: "Gold thesis" }),
    })

    await expect(deletePersonalNote(3)).resolves.toEqual({
      success: false,
      error: "Notes backend down",
    })
  })

  it.each([403, 409, 503])(
    "does not expose upstream details for a %i rename failure",
    async (status) => {
      const error = Object.assign(new Error("untrusted upstream detail"), {
        status,
      })
      vi.mocked(fetchAuthenticated).mockRejectedValue(error)

      await expect(
        updatePersonalNoteTitle(3, { title: "Gold thesis" })
      ).resolves.toEqual({ success: false, error: "Note rename failed" })
    }
  )
})
