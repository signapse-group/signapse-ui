import { beforeEach, describe, expect, it, vi } from "vitest"
const { testDictionary } = vi.hoisted(() => ({
  testDictionary: {
    personalNotes: {
      updateError: "Note update failed",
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
  updatePersonalNote,
} from "@/app/api/personal-notes/action"
import type { PersonalNoteMutationRequest } from "@/app/lib/personal-notes/definitions"

const noteContent: PersonalNoteMutationRequest["content"] = [
  { type: "p", children: [{ text: "Track gold" }] },
]

const noteRequest: PersonalNoteMutationRequest = {
  title: "Gold thesis",
  content: noteContent,
  contentSchemaVersion: 1,
}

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

  it("updates the saved title through the existing endpoint without placeholders", async () => {
    const untitled = { ...noteRequest, title: null }
    vi.mocked(fetchAuthenticated).mockResolvedValue({
      ...noteResponse,
      title: null,
    })

    await expect(updatePersonalNote(3, untitled)).resolves.toMatchObject({
      success: true,
    })
    expect(fetchAuthenticated).toHaveBeenCalledWith("/me/notes/3", {
      method: "PUT",
      body: JSON.stringify(untitled),
    })
  })

  it("keeps the existing delete action and reports update/delete failures", async () => {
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
    await expect(updatePersonalNote(3, noteRequest)).resolves.toEqual({
      success: false,
      error: "Notes backend down",
    })
    await expect(deletePersonalNote(3)).resolves.toEqual({
      success: false,
      error: "Notes backend down",
    })
  })
})
