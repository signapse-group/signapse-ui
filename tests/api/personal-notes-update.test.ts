import { afterEach, describe, expect, it, vi } from "vitest"

import {
  isPersonalNoteContentMeaningful,
  personalNoteContentForEditor,
} from "@/app/lib/personal-notes/content"
import type { PersonalNoteResponse } from "@/app/lib/personal-notes/definitions"
import {
  PERSONAL_NOTE_CONTENT_SCHEMA_VERSION,
  personalNoteResponseSchema,
} from "@/app/lib/personal-notes/definitions"
import {
  createPersonalNoteUpdateFormData,
  PersonalNoteImageUpdateError,
} from "@/app/lib/personal-notes/update-request"
import { updatePersonalNoteContent } from "@/app/api/personal-notes/update"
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
  imageTooLarge: "Image is too large",
  unsupportedImage: "Use PNG or JPEG",
  updateError: "Could not update note",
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

  it("creates a title-free multipart body with indexed new images and retained images", async () => {
    const content = [
      { type: "p", children: [{ text: "Updated" }] },
      {
        type: "img",
        url: "data:image/png;base64,AQID",
        children: [{ text: "" }],
      },
      {
        type: "img",
        url: "data:image/jpeg;base64,BAUG",
        children: [{ text: "" }],
      },
      {
        type: "img",
        imageId: 42,
        url: "/api/personal-notes/images/42",
        children: [{ text: "" }],
      },
    ] as unknown as Value

    const formData = createPersonalNoteUpdateFormData(content)
    const requestPart = formData.get("request") as Blob
    const request = JSON.parse(await requestPart.text())
    const imageParts = formData.getAll("images") as Blob[]

    expect(requestPart.type).toBe("application/json")
    expect(request).not.toHaveProperty("title")
    expect(request).toEqual({
      content: [
        { type: "p", children: [{ text: "Updated" }] },
        { type: "img", imageIndex: 0, children: [{ text: "" }] },
        { type: "img", imageIndex: 1, children: [{ text: "" }] },
        { type: "img", imageId: 42, children: [{ text: "" }] },
      ],
      contentSchemaVersion: PERSONAL_NOTE_CONTENT_SCHEMA_VERSION,
    })
    expect(imageParts).toHaveLength(2)
    expect(imageParts.map((part) => [part.type, part.size])).toEqual([
      ["image/png", 3],
      ["image/jpeg", 3],
    ])
  })

  it("rejects image types the producer does not accept", () => {
    const content = [
      {
        type: "img",
        url: "data:image/svg+xml;base64,PHN2Zz4=",
        children: [{ text: "" }],
      },
    ] as unknown as Value

    expect(() => createPersonalNoteUpdateFormData(content)).toThrow(
      new PersonalNoteImageUpdateError("unsupported-image")
    )
  })

  it("validates the nullable title in the successful producer response", () => {
    expect(personalNoteResponseSchema.safeParse(responseNote)).toMatchObject({
      success: true,
      data: { title: null, contentSchemaVersion: 1 },
    })
  })

  it("sends the form to the authenticated same-origin route and keeps a null title", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(responseNote), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    )
    vi.stubGlobal("fetch", fetchMock)
    const content = [
      { type: "p", children: [{ text: "Updated" }] },
    ] as unknown as Value

    const result = await updatePersonalNoteContent(3, content, "en", messages)

    expect(result).toEqual({ success: true, data: responseNote })
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(fetchMock.mock.calls[0][0]).toBe("/api/personal-notes/3")
    const options = fetchMock.mock.calls[0][1] as RequestInit
    expect(options.method).toBe("PUT")
    expect((options.headers as Record<string, string>)["Accept-Language"]).toBe(
      "en"
    )
    const requestPart = (options.body as FormData).get("request") as Blob
    expect(JSON.parse(await requestPart.text())).not.toHaveProperty("title")
  })

  it("keeps API failures and malformed success responses as failures", async () => {
    const failureFetch = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 502 }))
    vi.stubGlobal("fetch", failureFetch)
    const content = [
      { type: "p", children: [{ text: "Updated" }] },
    ] as unknown as Value

    await expect(
      updatePersonalNoteContent(3, content, "en", messages)
    ).resolves.toEqual({ success: false, error: messages.updateError })

    const malformedFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ ...responseNote, contentSchemaVersion: 2 }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }
      )
    )
    vi.stubGlobal("fetch", malformedFetch)
    await expect(
      updatePersonalNoteContent(3, content, "en", messages)
    ).resolves.toEqual({ success: false, error: messages.updateError })
  })
})
