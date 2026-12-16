import { describe, expect, it, vi } from "vitest"
import type { Value } from "platejs"

import {
  buildPersonalNoteCreateFormData,
  createPersonalNoteDirect,
} from "@/app/lib/personal-notes/create"
import {
  PERSONAL_NOTE_IMAGE_MAX_BYTES,
  PERSONAL_NOTE_JSON_MAX_BYTES,
  type PersonalNoteCreateRequest,
} from "@/app/lib/personal-notes/definitions"

function createRequest(
  content: Value = [{ type: "p", children: [{ text: "Draft" }] }]
): PersonalNoteCreateRequest {
  return { title: null, content, contentSchemaVersion: 1 }
}

function createFormData(
  content: Value,
  images: File[] = [],
  title: string | null = null
) {
  const formData = new FormData()
  formData.append(
    "request",
    new Blob(
      [
        JSON.stringify({
          title,
          content,
          contentSchemaVersion: 1,
        }),
      ],
      { type: "application/json" }
    )
  )
  images.forEach((image) => formData.append("images", image, image.name))
  return formData
}

function imageContent(count: number): Value {
  return [
    {
      type: "p",
      children: [
        { text: "Draft" },
        ...Array.from({ length: count }, (_, index) => ({
          type: "img",
          imageIndex: index,
          children: [{ text: "" }],
        })),
      ],
    },
  ]
}

function createdNote(imageCount = 0) {
  return {
    id: 41,
    title: null,
    contentSchemaVersion: 1,
    content: [
      {
        type: "p",
        children: [
          { text: "Draft" },
          ...Array.from({ length: imageCount }, (_, index) => ({
            type: "img",
            imageId: index + 90,
            children: [{ text: "" }],
          })),
        ],
      },
    ],
    createdDate: "2026-07-29T00:00:00.000Z",
    lastModifiedDate: "2026-07-29T00:00:00.000Z",
  }
}

function response(status: number, payload: unknown) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

describe("direct personal note creation", () => {
  it("sends one authenticated multipart request to the configured API origin", async () => {
    const firstUrl = "blob:first"
    const secondUrl = "blob:second"
    const firstFile = new File(["first"], "first.png", { type: "image/png" })
    const secondFile = new File(["second"], "second.jpg", {
      type: "image/jpeg",
    })
    const submission = buildPersonalNoteCreateFormData(
      createRequest([
        {
          type: "p",
          children: [
            { text: "Draft" },
            { type: "img", url: firstUrl, children: [{ text: "" }] },
            { type: "img", url: secondUrl, children: [{ text: "" }] },
          ],
        },
      ]),
      new Map([
        [firstUrl, firstFile],
        [secondUrl, secondFile],
      ])
    )
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      response(201, createdNote(2))
    )
    const getToken = vi.fn(async () => "fixture-user-token")

    await expect(
      createPersonalNoteDirect(
        submission.formData,
        getToken,
        "https://dev-api.signapse.cloud/",
        fetchImpl
      )
    ).resolves.toMatchObject({
      success: true,
      data: {
        content: [
          {
            children: [
              {},
              { imageId: 90, url: "/api/personal-notes/images/90" },
              { imageId: 91, url: "/api/personal-notes/images/91" },
            ],
          },
        ],
      },
    })

    expect(getToken).toHaveBeenCalledOnce()
    expect(fetchImpl).toHaveBeenCalledOnce()
    const [url, options] = fetchImpl.mock.calls[0]!
    if (!options) throw new Error("Expected a direct request options object")
    expect(url).toBe("https://dev-api.signapse.cloud/me/notes")
    expect(options).toMatchObject({
      method: "POST",
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      headers: {
        Accept: "application/json",
        Authorization: "Bearer fixture-user-token",
      },
    })
    expect(options.headers).not.toHaveProperty("Content-Type")
    expect(options.body).toBeInstanceOf(FormData)

    const outgoing = options.body as FormData
    const requestPart = outgoing.get("request") as Blob
    expect(requestPart.type).toBe("application/json")
    await expect(requestPart.text()).resolves.toContain('"imageIndex":0')
    await expect(requestPart.text()).resolves.toContain('"imageIndex":1')
    expect(
      outgoing.getAll("images").map((file) => (file as File).name)
    ).toEqual(["first.png", "second.jpg"])
  })

  it("keeps the exact 5 MiB JSON and individual image limits without a combined image cap", async () => {
    const overhead = JSON.stringify({
      title: null,
      content: [{ type: "p", children: [{ text: "" }] }],
      contentSchemaVersion: 1,
    }).length
    const exactJson = createFormData([
      {
        type: "p",
        children: [
          { text: "x".repeat(PERSONAL_NOTE_JSON_MAX_BYTES - overhead) },
        ],
      },
    ])
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      response(201, createdNote())
    )
    const getToken = vi.fn(async () => "fixture-user-token")
    const exactResult = await createPersonalNoteDirect(
      exactJson,
      getToken,
      "https://dev-api.signapse.cloud",
      fetchImpl
    )
    expect(exactResult.success).toBe(true)

    const tooLargeJson = createFormData([
      {
        type: "p",
        children: [
          { text: "x".repeat(PERSONAL_NOTE_JSON_MAX_BYTES - overhead + 1) },
        ],
      },
    ])
    await expect(
      createPersonalNoteDirect(
        tooLargeJson,
        getToken,
        "https://dev-api.signapse.cloud",
        fetchImpl
      )
    ).resolves.toEqual({ success: false, reason: "invalid-request" })

    const maximumImage = new File(
      [new Uint8Array(PERSONAL_NOTE_IMAGE_MAX_BYTES)],
      "max.png",
      { type: "image/png" }
    )
    const firstThreeMegabytes = new File(
      [new Uint8Array(3 * 1024 * 1024)],
      "first-three-megabytes.png",
      { type: "image/png" }
    )
    const secondThreeMegabytes = new File(
      [new Uint8Array(3 * 1024 * 1024)],
      "second-three-megabytes.jpg",
      { type: "image/jpeg" }
    )
    const largeImages = createFormData(imageContent(2), [
      firstThreeMegabytes,
      secondThreeMegabytes,
    ])
    const beforeLargeImages = fetchImpl.mock.calls.length
    await expect(
      createPersonalNoteDirect(
        largeImages,
        getToken,
        "https://dev-api.signapse.cloud",
        fetchImpl
      )
    ).resolves.toMatchObject({ success: true })
    expect(fetchImpl).toHaveBeenCalledTimes(beforeLargeImages + 1)
    expect(
      (fetchImpl.mock.calls.at(-1)?.[1]?.body as FormData).getAll("images")
    ).toHaveLength(2)

    const exactMaximumImage = createFormData(imageContent(1), [maximumImage])
    const beforeExactMaximumImage = fetchImpl.mock.calls.length
    await expect(
      createPersonalNoteDirect(
        exactMaximumImage,
        getToken,
        "https://dev-api.signapse.cloud",
        fetchImpl
      )
    ).resolves.toMatchObject({ success: true })
    expect(fetchImpl).toHaveBeenCalledTimes(beforeExactMaximumImage + 1)

    const oversizedImage = new File(
      [new Uint8Array(PERSONAL_NOTE_IMAGE_MAX_BYTES + 1)],
      "too-large.png",
      { type: "image/png" }
    )
    await expect(
      createPersonalNoteDirect(
        createFormData(imageContent(1), [oversizedImage]),
        getToken,
        "https://dev-api.signapse.cloud",
        fetchImpl
      )
    ).resolves.toEqual({
      success: false,
      reason: "invalid-image",
      imageIndex: 0,
    })
  })

  it.each([
    [0, { success: false, reason: "upload", imageIndex: 0 }],
    [1, { success: false, reason: "upload", imageIndex: 1 }],
    [undefined, { success: false, reason: "upload" }],
    [-1, { success: false, reason: "upload" }],
    [2, { success: false, reason: "upload" }],
  ])(
    "uses only an in-range NoteUploadError imageIndex (%s)",
    async (imageIndex, expected) => {
      const fetchImpl = vi.fn<typeof fetch>(async () =>
        response(502, { message: "upload failed", imageIndex })
      )
      const result = await createPersonalNoteDirect(
        createFormData(imageContent(2), [
          new File(["first"], "first.png", { type: "image/png" }),
          new File(["second"], "second.png", { type: "image/png" }),
        ]),
        async () => "fixture-user-token",
        "https://dev-api.signapse.cloud",
        fetchImpl
      )
      expect(result).toEqual(expected)
    }
  )

  it("fails closed for missing or non-HTTPS configuration and missing tokens", async () => {
    const formData = createFormData([
      { type: "p", children: [{ text: "Draft" }] },
    ])
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      response(201, createdNote())
    )
    const getToken = vi.fn(async () => "fixture-user-token")

    await expect(
      createPersonalNoteDirect(formData, getToken, undefined, fetchImpl)
    ).resolves.toEqual({ success: false, reason: "configuration" })
    await expect(
      createPersonalNoteDirect(
        formData,
        getToken,
        "http://evil.example",
        fetchImpl
      )
    ).resolves.toEqual({ success: false, reason: "configuration" })
    expect(getToken).not.toHaveBeenCalled()
    expect(fetchImpl).not.toHaveBeenCalled()

    await expect(
      createPersonalNoteDirect(
        formData,
        async () => null,
        "https://dev-api.signapse.cloud",
        fetchImpl
      )
    ).resolves.toEqual({ success: false, reason: "authentication" })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it.each([
    [401, "authentication"],
    [403, "forbidden"],
  ])("does not report success for HTTP %s", async (status, reason) => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      response(status, { message: "denied" })
    )
    await expect(
      createPersonalNoteDirect(
        createFormData([{ type: "p", children: [{ text: "Draft" }] }]),
        async () => "fixture-user-token",
        "https://dev-api.signapse.cloud",
        fetchImpl
      )
    ).resolves.toEqual({ success: false, reason })
  })

  it("keeps network and CORS failures as failed results", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => {
      throw new TypeError("Failed to fetch")
    })
    await expect(
      createPersonalNoteDirect(
        createFormData([{ type: "p", children: [{ text: "Draft" }] }]),
        async () => "fixture-user-token",
        "https://dev-api.signapse.cloud",
        fetchImpl
      )
    ).resolves.toEqual({ success: false, reason: "network" })
  })
})
