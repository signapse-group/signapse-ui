import { afterEach, beforeEach, expect, it, vi } from "vitest"
import {
  getCurrentDashboardEntry,
  getCurrentMe,
} from "@/app/lib/permissions-server"
import {
  starterKeySchema,
  type TemplateContent,
} from "@/app/lib/telegram/templates"
import {
  copyContent,
  copyStarter,
  createTemplate,
  discardDraft,
  duplicateTemplate,
  getStarters,
  getTemplate,
  listTemplates,
  saveDraft,
} from "@/app/api/telegram/templates"

vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => ({ userId: "fixture", getToken: async () => "test-token" }),
}))
vi.mock("@/app/lib/i18n/server", () => ({ getRequestLocale: async () => "vi" }))
vi.mock("@/app/lib/permissions-server", () => ({
  getCurrentMe: vi.fn(),
  getCurrentDashboardEntry: vi.fn(),
}))

const root = "https://api.example.test/telegram/analysis-templates"
const read = "telegram-template:read"
const create = "telegram-template:create"
const update = "telegram-template:update"
const schedules = "telegram-market-analysis-schedule:read"
const profile = {
  id: 8,
  preferredLanguage: null,
  currentWorkspace: null,
  permissions: [read, create, update, schedules],
}
const content: TemplateContent = {
  name: null,
  language: "zz-incomplete",
  configuration: {
    blocks: [
      { type: "TEXT", text: "x".repeat(4100) },
      { type: "AI", references: ["missing"] },
    ],
    publication: { includeChart: true, linkPrevious: false },
  },
}
const detail = {
  id: 13,
  revision: 0,
  content,
  schedules: [],
  status: "DRAFT",
  lastModifiedDate: "2026-12-31T05:00:00.123Z",
}
const summary = {
  id: 13,
  name: null,
  language: "ja",
  scheduleCount: 2,
  status: "UNPUBLISHED_CHANGES",
  lastModifiedDate: detail.lastModifiedDate,
}
const fetchMock = vi.fn<typeof fetch>()
const respond = (body: unknown, status = 200) =>
  fetchMock.mockResolvedValueOnce(Response.json(body, { status }))
beforeEach(() => {
  vi.stubEnv("API_BASE_URL", "https://api.example.test")
  vi.stubEnv("SIGNAPSE_AUTH_MODE", "")
  vi.stubGlobal("fetch", fetchMock)
  vi.mocked(getCurrentMe).mockResolvedValue(profile)
  vi.mocked(getCurrentDashboardEntry).mockResolvedValue({
    kind: "connection-error",
  })
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

it("authenticates and sends only declared filters with literal punctuation and no workspace", async () => {
  respond([summary])
  const query = {
    q: "  Gold & +?%  ",
    status: "UNPUBLISHED_CHANGES" as const,
    language: "ja",
    workspaceId: 9,
    $filter: "x",
    page: 4,
  }
  expect(await listTemplates(8, query)).toEqual({ data: [summary] })
  expect(fetchMock).toHaveBeenCalledWith(
    root + "?q=Gold+%26+%2B%3F%25&language=ja&status=UNPUBLISHED_CHANGES",
    expect.objectContaining({
      method: "GET",
      cache: "no-store",
      headers: expect.objectContaining({
        "Accept-Language": "vi",
        Authorization: "Bearer test-token",
      }),
    })
  )
  respond([])
  expect(await listTemplates(8, { q: " ", language: "" })).toEqual({ data: [] })
  expect(fetchMock.mock.calls[1][0]).toBe(root)
})

it("fails closed for stale identity and missing independent permissions", async () => {
  expect(await getTemplate(9, 13)).toEqual({ errorCode: "ACCOUNT_CHANGED" })
  vi.mocked(getCurrentMe).mockResolvedValueOnce(null)
  expect(await listTemplates(8, {})).toEqual({ errorCode: "REQUEST_FAILED" })
  vi.mocked(getCurrentMe).mockResolvedValueOnce(null)
  expect(await saveDraft(8, 13, 0, content)).toEqual({
    errorCode: "REQUEST_FAILED",
  })
  vi.mocked(getCurrentMe).mockResolvedValueOnce(null)
  vi.mocked(getCurrentDashboardEntry).mockResolvedValueOnce({
    kind: "inactive",
  })
  expect(await saveDraft(8, 13, 0, content)).toEqual({
    errorCode: "UNAUTHORIZED",
  })
  vi.mocked(getCurrentMe).mockResolvedValue({
    ...profile,
    permissions: [create, update],
  })
  expect(await createTemplate(8)).toEqual({ errorCode: "FORBIDDEN" })
  expect(await saveDraft(8, 13, 0, content)).toEqual({ errorCode: "FORBIDDEN" })
  vi.mocked(getCurrentMe).mockResolvedValue({ ...profile, permissions: [read] })
  for (const result of await Promise.all([
    copyContent(8, content),
    duplicateTemplate(8, 13, true),
    copyStarter(8, "MORNING_BRIEF", "EN"),
    discardDraft(8, 13, 0),
  ])) {
    expect(result).toEqual({ errorCode: "ACTION_FORBIDDEN" })
  }
  expect(fetchMock).not.toHaveBeenCalled()
})

it("returns links only with schedule read and restores blank content as nulls", async () => {
  const linked = {
    ...detail,
    content: {},
    schedules: [{ id: 1, name: "Gold", workspaceId: 30 }],
  }
  const empty = { name: null, language: null, configuration: null }
  respond(linked)
  expect(await getTemplate(8, 13)).toEqual({
    data: { ...linked, content: empty },
  })
  vi.mocked(getCurrentMe).mockResolvedValue({ ...profile, permissions: [read] })
  respond(linked)
  expect(await getTemplate(8, 13)).toEqual({
    data: { ...detail, content: empty },
  })
  respond([summary])
  expect(await listTemplates(8, {})).toEqual({
    data: [{ ...summary, scheduleCount: 0 }],
  })
})

it.each(["EN", "VI"] as const)(
  "uses the selected %s catalog and copy without serializing starter configuration",
  async (language) => {
    const starters = starterKeySchema.options.map((key) => ({
      key,
      illustration: "Preview",
      content,
    }))
    respond(starters)
    expect(await getStarters(8, language)).toEqual({ data: starters })
    respond(detail)
    expect(await copyStarter(8, "MORNING_BRIEF", language)).toEqual({
      data: detail,
    })
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      root + "/starters?language=" + language,
      root + "/starters/MORNING_BRIEF/copies?language=" + language,
    ])
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: "POST" })
    expect(fetchMock.mock.calls[1][1]).not.toHaveProperty("body")
  }
)

it("keeps creation, duplication and editor copy separate", async () => {
  for (let i = 0; i < 4; i++) respond(detail)
  await createTemplate(8)
  await duplicateTemplate(8, 12, false)
  await duplicateTemplate(8, 12, true)
  await copyContent(8, content)
  expect(
    fetchMock.mock.calls.map(([url, options]) => [
      url,
      options?.method,
      options?.body,
    ])
  ).toEqual([
    [root, "POST", undefined],
    [root + "/12/copies", "POST", undefined],
    [root + "/12/copies?draft=true", "POST", undefined],
    [root + "/copies", "POST", JSON.stringify(content)],
  ])
})

it("writes the entire editable snapshot and discards with the returned revision", async () => {
  respond({ ...detail, revision: 1 })
  expect(await saveDraft(8, 13, 0, content)).toEqual({
    data: { ...detail, revision: 1 },
  })
  respond({ ...detail, revision: 2, status: "APPLIED" })
  expect(await discardDraft(8, 13, 1)).toEqual({
    data: { ...detail, revision: 2, status: "APPLIED" },
  })
  expect(
    fetchMock.mock.calls.map(([url, options]) => [
      url,
      options?.method,
      options?.body,
    ])
  ).toEqual([
    [root + "/13/draft?revision=0", "PUT", JSON.stringify(content)],
    [root + "/13/draft?revision=1", "DELETE", undefined],
  ])
})

it("rejects malformed IDs, revisions, starter keys and partial or extended writes before fetch", async () => {
  const extra = { ...content, schedules: [] }
  const partial = { ...content, configuration: undefined }
  for (const result of await Promise.all([
    getTemplate(8, Number.MAX_SAFE_INTEGER + 1),
    discardDraft(8, 13, -1),
    copyStarter(8, "../copies", "EN"),
    saveDraft(8, 13, 0, extra),
    // @ts-expect-error A forged call omitted configuration.
    saveDraft(8, 13, 0, partial),
    // @ts-expect-error Personal languages are not starter languages.
    getStarters(8, "ja"),
  ]))
    expect(result).toEqual({ errorCode: "INVALID_INPUT" })
  expect(fetchMock).not.toHaveBeenCalled()
})

it.each([
  [409, "TEMPLATE_REVISION_CONFLICT", "TEMPLATE_REVISION_CONFLICT"],
  [409, "USER_PROVISIONING_REJECTED", "USER_PROVISIONING_REJECTED"],
  [409, "OTHER", "REQUEST_FAILED"],
  [403, "TEMPLATE_REVISION_CONFLICT", "ACTION_FORBIDDEN"],
  [404, "OTHER", "NOT_FOUND"],
  [400, "OTHER", "INVALID_INPUT"],
] as const)(
  "maps %i %s through authenticated transport without exposing upstream text",
  async (status, code, errorCode) => {
    respond({ code, message: "private details" }, status)
    expect(await saveDraft(8, 13, 0, content)).toEqual({ errorCode })
  }
)

it("does not acknowledge a mismatched template or retry uncertain writes", async () => {
  respond(detail)
  expect(await getTemplate(8, 12)).toEqual({ errorCode: "INVALID_RESPONSE" })
  respond(detail)
  expect(await saveDraft(8, 12, 0, content)).toEqual({
    errorCode: "INVALID_RESPONSE",
    uncertain: true,
  })
  fetchMock.mockRejectedValueOnce(new TypeError("lost"))
  expect(await discardDraft(8, 13, 0)).toEqual({
    errorCode: "REQUEST_FAILED",
    uncertain: true,
  })
  respond({}, 503)
  expect(await createTemplate(8)).toEqual({
    errorCode: "REQUEST_FAILED",
    uncertain: true,
  })
  expect(fetchMock).toHaveBeenCalledTimes(4)
})
