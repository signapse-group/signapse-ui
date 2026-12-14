import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Value } from "platejs"

const { testDictionary } = vi.hoisted(() => ({
  testDictionary: {
    personalNotes: {
      invalidContent: "Note content is invalid",
      createError: "Note create failed",
      imageInvalid: "Image {index} is invalid",
      imageUploadFailed: "Note images could not be saved",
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
  createPersonalNote,
  deletePersonalNote,
  getPersonalNote,
  getPersonalNotes,
  updatePersonalNote,
} from "@/app/api/personal-notes/action"
import {
  getPersonalNoteImageIndexes,
  hasMeaningfulPersonalNoteContent,
  personalNoteCreateSchema,
  personalNoteMutationSchema,
  type PersonalNoteMutationRequest,
} from "@/app/lib/personal-notes/definitions"
import {
  buildPersonalNoteCreateFormData,
  getPersonalNoteImageIds,
  replaceSavedLocalImageUrls,
} from "@/app/lib/personal-notes/create"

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

function createFormData(
  request: PersonalNoteMutationRequest,
  images: File[] = []
) {
  const formData = new FormData()
  formData.append("request", JSON.stringify(request))
  images.forEach((image) => formData.append("images", image, image.name))
  return formData
}

describe("Personal Notes actions", () => {
  beforeEach(() => {
    vi.mocked(fetchAuthenticated).mockReset()
  })

  it("reads list/detail data with the shared query serializer", async () => {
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

  it("requires an explicit nullable title and sends null without substituting UI copy", async () => {
    const noteWithoutTitle = { content: noteContent, contentSchemaVersion: 1 }
    expect(personalNoteMutationSchema.safeParse(noteWithoutTitle).success).toBe(
      false
    )

    const untitled = { ...noteRequest, title: null }
    vi.mocked(fetchAuthenticated).mockResolvedValue({
      ...noteResponse,
      title: null,
    })
    await expect(
      createPersonalNote(createFormData(untitled))
    ).resolves.toMatchObject({
      success: true,
    })
    await expect(updatePersonalNote(3, untitled)).resolves.toMatchObject({
      success: true,
    })
    expect(fetchAuthenticated).toHaveBeenNthCalledWith(
      1,
      "/me/notes",
      expect.objectContaining({ method: "POST", body: expect.any(FormData) })
    )
    expect(fetchAuthenticated).toHaveBeenNthCalledWith(2, "/me/notes/3", {
      method: "PUT",
      body: JSON.stringify(untitled),
    })
  })

  it("creates, updates, and deletes valid notes", async () => {
    vi.mocked(fetchAuthenticated).mockResolvedValue(noteResponse)

    await expect(
      createPersonalNote(createFormData(noteRequest))
    ).resolves.toEqual({
      success: true,
      data: noteResponse,
    })
    const createBody = vi.mocked(fetchAuthenticated).mock.calls[0]?.[1]?.body
    expect(createBody).toBeInstanceOf(FormData)
    const createRequestPart = (createBody as FormData).get("request")
    expect(createRequestPart).toBeInstanceOf(Blob)
    expect((createRequestPart as Blob).type).toBe("application/json")
    await expect((createRequestPart as Blob).text()).resolves.toBe(
      JSON.stringify(noteRequest)
    )

    await expect(updatePersonalNote(3, noteRequest)).resolves.toEqual({
      success: true,
      data: noteResponse,
    })
    expect(fetchAuthenticated).toHaveBeenCalledWith("/me/notes/3", {
      method: "PUT",
      body: JSON.stringify(noteRequest),
    })

    vi.mocked(fetchAuthenticated).mockResolvedValue(undefined)
    await expect(deletePersonalNote(3)).resolves.toEqual({
      success: true,
      data: undefined,
    })
    expect(fetchAuthenticated).toHaveBeenCalledWith("/me/notes/3", {
      method: "DELETE",
    })
  })

  it("rejects invalid content and returns action errors", async () => {
    const invalid = await createPersonalNote(
      createFormData({ ...noteRequest, content: [] })
    )
    expect(invalid).toEqual({
      success: false,
      error: testDictionary.personalNotes.invalidContent,
    })
    expect(fetchAuthenticated).not.toHaveBeenCalled()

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

  it("preserves authentication errors for image note creation", async () => {
    const error = Object.assign(new Error("Permission denied"), { status: 403 })
    vi.mocked(fetchAuthenticated).mockRejectedValue(error)

    await expect(
      createPersonalNote(
        createFormData(
          {
            title: null,
            content: [
              {
                type: "p",
                children: [
                  { type: "img", imageIndex: 0, children: [{ text: "" }] },
                ],
              },
            ] as Value,
            contentSchemaVersion: 1,
          },
          [new File(["image"], "note.png", { type: "image/png" })]
        )
      )
    ).resolves.toEqual({ success: false, error: "Permission denied" })
  })

  it("validates meaningful content and requires one image part per image index", async () => {
    const emptyContent = [
      { type: "p", children: [{ text: " \n " }] },
      {
        type: "table",
        children: [
          { type: "tr", children: [{ type: "td", children: [{ text: "" }] }] },
        ],
      },
    ]
    expect(hasMeaningfulPersonalNoteContent(emptyContent)).toBe(false)
    expect(
      personalNoteCreateSchema.safeParse({
        title: null,
        content: emptyContent,
        contentSchemaVersion: 1,
      }).success
    ).toBe(false)
    expect(
      hasMeaningfulPersonalNoteContent([
        { type: "equation", value: "x + 2", children: [{ text: "" }] },
      ])
    ).toBe(true)
    expect(
      hasMeaningfulPersonalNoteContent([
        {
          type: "p",
          children: [{ type: "img", imageIndex: 0, children: [{ text: "" }] }],
        },
      ])
    ).toBe(true)
    expect(
      hasMeaningfulPersonalNoteContent([
        {
          type: "media_embed",
          url: "https://example.test/media",
          children: [{ text: "" }],
        },
      ])
    ).toBe(true)

    const imageContent = [
      {
        type: "p",
        children: [
          { text: "Before image" },
          { type: "img", imageIndex: 0, children: [{ text: "" }] },
        ],
      },
    ]
    expect(getPersonalNoteImageIndexes(imageContent)).toEqual([0])
    const badFormData = createFormData(
      { title: null, content: imageContent as Value, contentSchemaVersion: 1 },
      []
    )
    await expect(createPersonalNote(badFormData)).resolves.toEqual({
      success: false,
      error: testDictionary.personalNotes.invalidContent,
    })
    expect(fetchAuthenticated).not.toHaveBeenCalled()
  })

  it("replaces pasted image URLs with ordered image indexes and preserves saved IDs", async () => {
    const firstUrl = "blob:note-image-1"
    const secondUrl = "blob:note-image-2"
    const firstFile = new File(["one"], "one.png", { type: "image/png" })
    const secondFile = new File(["two"], "two.jpg", { type: "image/jpeg" })
    const imageContent: Value = [
      {
        type: "p",
        children: [
          { type: "img", url: firstUrl, children: [{ text: "" }] },
          { type: "img", url: secondUrl, children: [{ text: "" }] },
        ],
      },
    ]
    const submission = buildPersonalNoteCreateFormData(
      { title: null, content: imageContent, contentSchemaVersion: 1 },
      new Map([
        [firstUrl, firstFile],
        [secondUrl, secondFile],
      ])
    )

    expect(submission.hasUnmappedImage).toBe(false)
    expect(submission.imageUrls).toEqual([firstUrl, secondUrl])
    expect(submission.formData.getAll("images")).toEqual([
      firstFile,
      secondFile,
    ])
    const request = JSON.parse(String(submission.formData.get("request")))
    expect(request).toMatchObject({
      title: null,
      content: [
        {
          children: [
            { type: "img", imageIndex: 0 },
            { type: "img", imageIndex: 1 },
          ],
        },
      ],
    })
    expect(JSON.stringify(request)).not.toContain(firstUrl)

    expect(
      getPersonalNoteImageIds([
        { type: "img", imageId: 91, children: [{ text: "" }] },
      ])
    ).toEqual([91])
    expect(
      replaceSavedLocalImageUrls(
        imageContent,
        new Map([
          [firstUrl, [91]],
          [secondUrl, [92]],
        ]),
        new Map([
          [firstUrl, firstFile],
          [secondUrl, secondFile],
        ])
      )
    ).toMatchObject({
      hasUnmatchedImage: false,
      content: [
        {
          children: [
            { type: "img", imageId: 91 },
            { type: "img", imageId: 92 },
          ],
        },
      ],
    })
  })

  it("sends indexed images as repeated multipart parts and hydrates private read URLs", async () => {
    const imageContent = [
      {
        type: "p",
        children: [
          { text: "Image note" },
          { type: "img", imageIndex: 0, children: [{ text: "" }] },
        ],
      },
    ]
    const request = {
      title: null,
      content: imageContent as Value,
      contentSchemaVersion: 1 as const,
    }
    const file = new File(["fixture"], "pasted-image.png", {
      type: "image/png",
    })
    const formData = createFormData(request, [file])
    const response = {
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
    }
    vi.mocked(fetchAuthenticated).mockResolvedValue(response)

    await expect(createPersonalNote(formData)).resolves.toMatchObject({
      success: true,
      data: {
        content: [
          {
            children: [
              {},
              { url: "/api/personal-notes/images/44", imageId: 44 },
            ],
          },
        ],
      },
    })

    const apiFormData = vi.mocked(fetchAuthenticated).mock.calls[0]?.[1]
      ?.body as FormData
    expect(apiFormData.getAll("images")).toHaveLength(1)
    expect(apiFormData.get("images")).toBeInstanceOf(File)
    const jsonPart = apiFormData.get("request") as Blob
    expect(JSON.parse(await jsonPart.text())).toMatchObject({
      title: null,
      content: [
        {
          children: [{ text: "Image note" }, { type: "img", imageIndex: 0 }],
        },
      ],
      contentSchemaVersion: 1,
    })

    vi.mocked(fetchAuthenticated).mockResolvedValue(response)
    await expect(getPersonalNote(3)).resolves.toMatchObject({
      content: [
        {
          children: [{}, { imageId: 44, url: "/api/personal-notes/images/44" }],
        },
      ],
    })
  })

  it("reports server image failure without creating an empty or partial note", async () => {
    const imageContent = [
      {
        type: "p",
        children: [
          { text: "Image note" },
          { type: "img", imageIndex: 0, children: [{ text: "" }] },
        ],
      },
    ]
    vi.mocked(fetchAuthenticated).mockRejectedValue(
      new Error("generic backend detail")
    )
    const result = await createPersonalNote(
      createFormData(
        {
          title: null,
          content: imageContent as Value,
          contentSchemaVersion: 1,
        },
        [new File(["fixture"], "pasted-image.png", { type: "image/png" })]
      )
    )
    expect(result).toEqual({
      success: false,
      error: testDictionary.personalNotes.imageUploadFailed,
    })
  })
})
