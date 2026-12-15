import { afterEach, describe, expect, it, vi } from "vitest"

import {
  isPersonalNoteContentMeaningful,
  personalNoteContentForEditor,
  personalNoteUploadImagePath,
} from "@/app/lib/personal-notes/content"
import type { PersonalNoteResponse } from "@/app/lib/personal-notes/definitions"
import {
  PERSONAL_NOTE_CONTENT_SCHEMA_VERSION,
  personalNoteResponseSchema,
} from "@/app/lib/personal-notes/definitions"
import { updatePersonalNoteContent } from "@/app/lib/personal-notes/update"
import {
  createPersonalNoteUpdateFormData,
  PersonalNoteContentUpdateError,
  PersonalNoteImageUpdateError,
} from "@/app/lib/personal-notes/update-request"
import type { Value } from "platejs"

const responseNote: PersonalNoteResponse = {
  id: 3,
  title: null,
  content: [{ type: "p", children: [{ text: "Updated" }] }],
  contentSchemaVersion: PERSONAL_NOTE_CONTENT_SCHEMA_VERSION,
  createdDate: "2026-12-15T00:00:00Z",
  lastModifiedDate: "2026-12-15T00:01:00Z",
}

const messages = {
  apiNotConfigured: "Note service is not configured",
  authenticationRequired: "Sign in before saving",
  contentTooLarge: "Content is too large",
  invalidContent: "Invalid note content",
  imageTooLarge: "Image is too large",
  unsupportedImage: "Use PNG or JPEG",
  unsupportedVersion: "Unsupported note version",
  updateError: "Could not update note",
}

function updateOptions(
  getToken: () => Promise<string | null> = vi.fn(async () => "clerk-token")
) {
  return {
    apiBaseUrl: "https://api.example.test",
    getToken,
    messages,
  }
}

function pngDataUrl(width = 1, height = 1, size = 24) {
  const bytes = Buffer.alloc(size)
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes)
  Buffer.from("IHDR").copy(bytes, 12)
  bytes.writeUInt32BE(width, 16)
  bytes.writeUInt32BE(height, 20)
  return `data:image/png;base64,${bytes.toString("base64")}`
}

function jpegDataUrl(width = 1, height = 1, size = 32) {
  const bytes = Buffer.alloc(size)
  bytes.set([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08])
  bytes[7] = (height >> 8) & 0xff
  bytes[8] = height & 0xff
  bytes[9] = (width >> 8) & 0xff
  bytes[10] = width & 0xff
  return `data:image/jpeg;base64,${bytes.toString("base64")}`
}

function noteContent(text = "Updated"): Value {
  return [{ type: "p", children: [{ text }] }]
}

function imageNode(url: string) {
  return { type: "img", url, children: [{ text: "" }] }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("personal note update content", () => {
  it("treats whitespace, formatting and empty tables as empty", () => {
    expect(
      isPersonalNoteContentMeaningful([
        { type: "p", children: [{ text: " \n\t " }] },
        {
          type: "table",
          children: [
            {
              type: "tr",
              children: [
                {
                  type: "td",
                  children: [{ type: "p", children: [{ text: " " }] }],
                },
              ],
            },
          ],
        },
        { type: "p", bold: true, children: [{ text: "" }] },
      ])
    ).toBe(false)
  })

  it.each([
    ["text", [{ type: "p", children: [{ text: "hello" }] }]],
    ["formula", [{ type: "equation", value: "x + 1", children: [] }]],
    ["saved image", [{ type: "img", imageId: 8, children: [{ text: "" }] }]],
    [
      "media",
      [{ type: "video", url: "https://example.com/watch", children: [] }],
    ],
  ])("treats %s as meaningful content", (_kind, content) => {
    expect(isPersonalNoteContentMeaningful(content)).toBe(true)
  })

  it("maps saved private image IDs to the same-origin image proxy", () => {
    const content = [
      { type: "img", imageId: 42, children: [{ text: "" }] },
    ] as unknown as Value

    expect(personalNoteContentForEditor(content)[0]).toMatchObject({
      type: "img",
      imageId: 42,
      url: "/api/personal-notes/images/42",
    })
    expect(content[0]).not.toHaveProperty("url")
  })

  it("builds a title-free multipart body with new images indexed around saved images", async () => {
    const content = [
      { type: "p", children: [{ text: "Updated" }] },
      imageNode(pngDataUrl()),
      {
        type: "img",
        imageId: 42,
        url: "/api/personal-notes/images/42",
        children: [{ text: "" }],
      },
      imageNode(jpegDataUrl()),
    ] as unknown as Value

    const formData = await createPersonalNoteUpdateFormData(content)
    const requestPart = formData.get("request") as Blob
    const request = JSON.parse(await requestPart.text())
    const imageParts = formData.getAll("images") as Blob[]

    expect(requestPart.type).toBe("application/json")
    expect(request).not.toHaveProperty("title")
    expect(request).toEqual({
      content: [
        { type: "p", children: [{ text: "Updated" }] },
        { type: "img", imageIndex: 0, children: [{ text: "" }] },
        {
          type: "img",
          imageId: 42,
          children: [{ text: "" }],
        },
        { type: "img", imageIndex: 1, children: [{ text: "" }] },
      ],
      contentSchemaVersion: PERSONAL_NOTE_CONTENT_SCHEMA_VERSION,
    })
    expect(imageParts).toHaveLength(2)
    expect(imageParts.map((part) => [part.type, part.size])).toEqual([
      ["image/png", 24],
      ["image/jpeg", 32],
    ])
  })

  it("accepts one 5 MiB image and multiple 3 MiB images without a total cap", async () => {
    const exactLimit = pngDataUrl(1, 1, 5 * 1024 * 1024)
    const oneImage = await createPersonalNoteUpdateFormData([
      noteContent()[0],
      imageNode(exactLimit),
    ] as unknown as Value)
    expect((oneImage.get("images") as Blob).size).toBe(5 * 1024 * 1024)

    const threeMiB = pngDataUrl(1, 1, 3 * 1024 * 1024)
    const multipleImages = await createPersonalNoteUpdateFormData([
      noteContent()[0],
      imageNode(threeMiB),
      imageNode(threeMiB),
    ] as unknown as Value)
    const parts = multipleImages.getAll("images") as Blob[]
    expect(parts).toHaveLength(2)
    expect(parts.reduce((total, part) => total + part.size, 0)).toBeGreaterThan(
      4.5 * 1024 * 1024
    )
  })

  it("rejects images over 5 MiB or 25 million pixels", async () => {
    const exactPixelLimit = await createPersonalNoteUpdateFormData([
      noteContent()[0],
      imageNode(pngDataUrl(5000, 5000)),
    ] as unknown as Value)
    expect(exactPixelLimit.getAll("images")).toHaveLength(1)

    await expect(
      createPersonalNoteUpdateFormData([
        noteContent()[0],
        imageNode(pngDataUrl(1, 1, 5 * 1024 * 1024 + 1)),
      ] as unknown as Value)
    ).rejects.toThrow(new PersonalNoteImageUpdateError("image-too-large", 0))

    await expect(
      createPersonalNoteUpdateFormData([
        noteContent()[0],
        imageNode(pngDataUrl(5001, 5000)),
      ] as unknown as Value)
    ).rejects.toThrow(new PersonalNoteImageUpdateError("image-too-large", 0))
  })

  it("rejects unsupported images, empty content and JSON over 5 MiB", async () => {
    await expect(
      createPersonalNoteUpdateFormData([
        noteContent()[0],
        imageNode("data:image/svg+xml;base64,PHN2Zz4="),
      ] as unknown as Value)
    ).rejects.toThrow(
      new PersonalNoteImageUpdateError("unsupported-image", 0)
    )
    await expect(
      createPersonalNoteUpdateFormData(noteContent(" \n "))
    ).rejects.toThrow(new PersonalNoteContentUpdateError("invalid-content"))
    await expect(
      createPersonalNoteUpdateFormData(noteContent("a".repeat(5 * 1024 * 1024)))
    ).rejects.toThrow(new PersonalNoteContentUpdateError("content-too-large"))
  })

  it("sends one authenticated multipart PUT directly to the configured API origin", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(responseNote), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    )
    const getToken = vi.fn(async () => "clerk-token")
    vi.stubGlobal("fetch", fetchMock)
    const content = noteContent("Updated")

    const result = await updatePersonalNoteContent(
      3,
      content,
      "en",
      updateOptions(getToken)
    )

    expect(result).toEqual({ success: true, data: responseNote })
    expect(getToken).toHaveBeenCalledOnce()
    expect(fetchMock).toHaveBeenCalledOnce()
    const [target, options] = fetchMock.mock.calls[0] as [URL, RequestInit]
    expect(String(target)).toBe("https://api.example.test/me/notes/3")
    expect(options).toMatchObject({
      method: "PUT",
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
    })
    expect(options.headers).toEqual({
      Accept: "application/json",
      "Accept-Language": "en",
      Authorization: "Bearer clerk-token",
    })
    expect(options.headers).not.toHaveProperty("Content-Type")
    const formData = options.body as FormData
    const requestPart = formData.get("request") as Blob
    expect(requestPart.type).toBe("application/json")
    expect(JSON.parse(await requestPart.text())).not.toHaveProperty("title")
    expect(formData.getAll("images")).toHaveLength(0)
  })

  it("fails closed when the configured origin or Clerk token is missing", async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    const content = noteContent()
    const tokenOptions = updateOptions(vi.fn(async () => null))

    await expect(
      updatePersonalNoteContent(3, content, "en", {
        ...tokenOptions,
        apiBaseUrl: "http://api.example.test",
      })
    ).resolves.toEqual({ success: false, error: messages.apiNotConfigured })
    expect(tokenOptions.getToken).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()

    await expect(
      updatePersonalNoteContent(3, content, "en", tokenOptions)
    ).resolves.toEqual({
      success: false,
      error: messages.authenticationRequired,
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([0, 1])(
    "maps imageIndex %i to the right new image when saved images are interleaved",
    async (imageIndex) => {
      const content = [
        { type: "img", imageId: 42, children: [{ text: "" }] },
        imageNode(pngDataUrl()),
        { type: "img", imageId: 44, children: [{ text: "" }] },
        imageNode(jpegDataUrl()),
        { type: "img", imageId: 43, children: [{ text: "" }] },
      ] as unknown as Value
      const fetchMock = vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({ message: "Upload failed", imageIndex }),
            { status: 502 }
          )
        )
      vi.stubGlobal("fetch", fetchMock)

      await expect(
        updatePersonalNoteContent(3, content, "en", updateOptions())
      ).resolves.toEqual({
        success: false,
        error: messages.updateError,
        imageIndex,
      })
      expect(personalNoteUploadImagePath(content, 0)).toEqual([1])
      expect(personalNoteUploadImagePath(content, 1)).toEqual([3])
      const formData = fetchMock.mock.calls[0][1].body as FormData
      expect(formData.getAll("images")).toHaveLength(2)
    }
  )

  it("reindexes the remaining upload after an earlier failed image is removed", async () => {
    const content = [
      { type: "img", imageId: 42, children: [{ text: "" }] },
      imageNode(pngDataUrl()),
      { type: "img", imageId: 43, children: [{ text: "" }] },
      imageNode(jpegDataUrl()),
    ] as unknown as Value
    const failedPath = personalNoteUploadImagePath(content, 1)
    expect(failedPath).toEqual([3])

    const retryContent = [content[0], content[2], content[3]] as Value
    expect(personalNoteUploadImagePath(retryContent, 0)).toEqual([2])

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(responseNote), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    )
    vi.stubGlobal("fetch", fetchMock)
    await updatePersonalNoteContent(3, retryContent, "en", updateOptions())

    const formData = fetchMock.mock.calls[0][1].body as FormData
    const request = JSON.parse(await (formData.get("request") as Blob).text())
    expect(request.content[2]).toMatchObject({ type: "img", imageIndex: 0 })
    expect(formData.getAll("images")).toHaveLength(1)
  })

  it("localizes and indexes a rejected image after saved and new images", async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    const content = [
      { type: "img", imageId: 42, children: [{ text: "" }] },
      imageNode(pngDataUrl()),
      { type: "img", imageId: 43, children: [{ text: "" }] },
      imageNode("data:image/svg+xml;base64,PHN2Zz4="),
    ] as unknown as Value

    await expect(
      updatePersonalNoteContent(3, content, "en", updateOptions())
    ).resolves.toEqual({
      success: false,
      error: messages.unsupportedImage,
      imageIndex: 1,
      clientValidation: true,
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([undefined, -1, 2, 1.5])(
    "does not guess an invalid imageIndex (%s)",
    async (imageIndex) => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: "Upload failed", imageIndex }), {
          status: 502,
        })
      )
      vi.stubGlobal("fetch", fetchMock)
      const content = [
        noteContent()[0],
        imageNode(pngDataUrl()),
      ] as unknown as Value

      await expect(
        updatePersonalNoteContent(3, content, "en", updateOptions())
      ).resolves.toEqual({ success: false, error: messages.updateError })
    }
  )

  it("keeps unsupported-version responses distinct from provisioning errors", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "unsupported" }), {
          status: 409,
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: "USER_PROVISIONING_REJECTED" }), {
          status: 409,
        })
      )
    vi.stubGlobal("fetch", fetchMock)

    await expect(
      updatePersonalNoteContent(3, noteContent(), "en", updateOptions())
    ).resolves.toEqual({
      success: false,
      error: messages.unsupportedVersion,
      unsupportedVersion: true,
    })
    await expect(
      updatePersonalNoteContent(3, noteContent(), "en", updateOptions())
    ).resolves.toEqual({ success: false, error: messages.updateError })
  })

  it("does not report success for authorization, network or malformed-response failures", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 403 }))
      .mockRejectedValueOnce(new Error("network failure"))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ ...responseNote, contentSchemaVersion: 2 }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
    vi.stubGlobal("fetch", fetchMock)

    for (let index = 0; index < 4; index += 1) {
      await expect(
        updatePersonalNoteContent(3, noteContent(), "en", updateOptions())
      ).resolves.toEqual({ success: false, error: messages.updateError })
    }
  })

  it("validates nullable titles in successful producer responses", () => {
    expect(personalNoteResponseSchema.safeParse(responseNote)).toMatchObject({
      success: true,
      data: { title: null, contentSchemaVersion: 1 },
    })
  })
})
