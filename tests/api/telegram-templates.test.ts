import { getPreviewQuota, generatePreview } from "@/app/api/telegram/ai-preview"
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
  inspectDeletion,
  deleteTemplate,
  getAppliedTemplates,
  getTemplateSamples,
  getTemplateVariables,
  validateTemplate,
  applyTemplate,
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

const impact = {
  revision: 2,
  scheduleCount: 2,
  workspaceCount: 1,
  errors: [],
  warnings: [{ code: "MISSING_RISK", path: "configuration.blocks" }],
}
const applied = {
  name: "Gold",
  language: "vi",
  configuration: { blocks: [{ id: "price", type: "DATA", field: "V07" }] },
}
const confirmation = "opaque+token &=/?"

it("keeps the applied metadata catalog independent of library access", async () => {
  const items = [{ id: 9, name: "Gold", language: "vi" }]
  expect(await getAppliedTemplates(8)).toEqual({ errorCode: "FORBIDDEN" })
  vi.mocked(getCurrentMe).mockResolvedValue({
    ...profile,
    permissions: ["telegram-template:use"],
  })
  expect(await getTemplateSamples(8)).toEqual({ errorCode: "FORBIDDEN" })
  expect(await getAppliedTemplates(99)).toEqual({
    errorCode: "ACCOUNT_CHANGED",
  })
  expect(fetchMock).not.toHaveBeenCalled()
  respond(items)
  expect(await getAppliedTemplates(8)).toEqual({ data: items })
  expect(fetchMock).toHaveBeenCalledWith(
    root + "/applied",
    expect.objectContaining({ method: "GET" })
  )
  for (const bad of [
    [...items, ...items],
    [{ ...items[0], status: "DRAFT" }],
  ]) {
    respond(bad)
    expect(await getAppliedTemplates(8)).toEqual({
      errorCode: "INVALID_RESPONSE",
    })
  }
})
it("accepts only the full grid of unique samples with all raw directional fields", async () => {
  const keys = [
    ...Array.from(
      { length: 30 },
      (_, i) => "V" + String(i + 1).padStart(2, "0")
    ),
    "V12:D1",
    "V13:D1",
    "V25:BREAKS_ABOVE",
    "V25:BREAKS_BELOW",
  ]
  const variables = Object.fromEntries(
    keys.map((k) => [k, { state: "MISSING", raw: null, en: null, vi: null }])
  )
  const samples = ["XAU/USD", "BTC/USDT", "EUR/USD", "WTI"].flatMap((asset) =>
    [
      "FULL",
      "BUY",
      "SELL",
      "WAIT",
      "NO_EVENT",
      "NO_SIGNAL",
      "MISSING_TECHNICAL",
    ].map((scenario) => ({
      asset,
      scenario,
      precision: asset === "EUR/USD" ? 5 : 2,
      analysisTime: "2026-11-23T09:00:00+07:00",
      timezone: "Asia/Bangkok",
      priceTime: "2026-11-23T08:59:45+07:00",
      eventCurrency: null,
      variables,
      zones: {},
      projections: [],
      evidence: {},
    }))
  )
  respond(samples)
  expect(await getTemplateSamples(8)).toEqual({ data: samples })
  expect(fetchMock).toHaveBeenCalledWith(
    root + "/samples",
    expect.objectContaining({ method: "GET" })
  )
  for (const bad of [
    samples.slice(1),
    [samples[1], ...samples.slice(1)],
    [{ ...samples[0], variables: {} }, ...samples.slice(1)],
  ]) {
    respond(bad)
    expect(await getTemplateSamples(8)).toEqual({
      errorCode: "INVALID_RESPONSE",
    })
  }
})
it("loads the complete variable catalog with read access and preserves option order", async () => {
  vi.mocked(getCurrentMe).mockResolvedValue({ ...profile, permissions: [read] })
  const variables = Array.from({ length: 30 }, (_, i) => ({
    id: "V" + String(i + 1).padStart(2, "0"),
    type: i < 25 ? "DATA" : "AI",
    source: "S01",
    market: false,
    options: i === 6 ? { unit: ["OFF", "ON"] } : {},
  }))
  respond(variables)
  expect(await getTemplateVariables(8)).toEqual({ data: variables })
  expect(fetchMock).toHaveBeenCalledWith(
    root + "/variables",
    expect.objectContaining({ method: "GET" })
  )
  respond([...variables.slice(1), variables[1]])
  expect(await getTemplateVariables(8)).toEqual({
    errorCode: "INVALID_RESPONSE",
  })
  respond([{ ...variables[0], options: { unit: [] } }, ...variables.slice(1)])
  expect(await getTemplateVariables(8)).toEqual({
    errorCode: "INVALID_RESPONSE",
  })
})

it("requires template update instead of create and does not submit invalid confirmations", async () => {
  vi.mocked(getCurrentMe).mockResolvedValue({
    ...profile,
    permissions: [read, create],
  })
  expect(await validateTemplate(8, 13, 0)).toEqual({
    errorCode: "ACTION_FORBIDDEN",
  })
  expect(await applyTemplate(8, 13, 0, confirmation)).toEqual({
    errorCode: "ACTION_FORBIDDEN",
  })
  expect(await applyTemplate(8, 13, 0, " ")).toEqual({
    errorCode: "INVALID_INPUT",
  })
  expect(await validateTemplate(8, 13, -1)).toEqual({
    errorCode: "INVALID_INPUT",
  })
  expect(await applyTemplate(9, 13, 0, confirmation)).toEqual({
    errorCode: "ACCOUNT_CHANGED",
  })
  expect(fetchMock).not.toHaveBeenCalled()
})

it("submits the reviewed revision and opaque confirmation unchanged, without a document or schedule writes", async () => {
  vi.mocked(getCurrentMe).mockResolvedValue({
    ...profile,
    permissions: [
      read,
      update,
      schedules,
      "telegram-template:use",
      "telegram-market-analysis-schedule:update",
    ],
  })
  const reviewed = { ...impact, confirmation, applied }
  respond(reviewed)
  expect(await validateTemplate(8, 13, 2)).toEqual({ data: reviewed })
  const result = { ...impact, revision: 3, applied }
  respond(result)
  expect(await applyTemplate(8, 13, 2, confirmation)).toEqual({ data: result })
  expect(
    fetchMock.mock.calls.map(([url, options]) => [
      url,
      options?.method,
      options?.body,
    ])
  ).toEqual([
    [root + "/13/validate?revision=2", "POST", undefined],
    [
      root + "/13/apply?revision=2&confirmation=opaque%2Btoken+%26%3D%2F%3F",
      "POST",
      undefined,
    ],
  ])
})

it("retains issues and previous snapshot when validation or apply is rejected", async () => {
  const rejected = {
    ...impact,
    errors: [{ code: "NAME_TAKEN", path: "name" }],
    applied,
  }
  respond(rejected)
  expect(await validateTemplate(8, 13, 2)).toEqual({ data: rejected })
  respond(rejected, 422)
  expect(await applyTemplate(8, 13, 2, confirmation)).toEqual({
    data: rejected,
  })
})

it("rejects stale or inconsistent receipts including a previous effective version on 422", async () => {
  respond({ ...impact, revision: 1, confirmation })
  expect(await validateTemplate(8, 13, 2)).toEqual({
    errorCode: "INVALID_RESPONSE",
  })
  respond(impact)
  expect(await validateTemplate(8, 13, 2)).toEqual({
    errorCode: "INVALID_RESPONSE",
  })
  for (const [status, result] of [
    [200, { ...impact, applied }],
    [200, { ...impact, revision: 3 }],
    [422, { ...impact, applied, revision: 3 }],
  ] as const) {
    respond(result, status)
    expect(await applyTemplate(8, 13, 2, confirmation)).toEqual({
      errorCode: "INVALID_RESPONSE",
      uncertain: true,
    })
  }
})

it.each([
  "TEMPLATE_IMPACT_CHANGED",
  "TEMPLATE_REVISION_CONFLICT",
  "USER_PROVISIONING_REJECTED",
])(
  "identifies %s without logging confirmation or replaying apply",
  async (code) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    respond({ code }, 409)
    expect(await applyTemplate(8, 13, 2, confirmation)).toEqual({
      errorCode: code,
    })
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(JSON.stringify(log.mock.calls)).not.toContain("opaque")
  }
)

it("treats lost apply responses as uncertain and keeps scope denials distinct", async () => {
  respond({}, 403)
  expect(await validateTemplate(8, 13, 2)).toEqual({
    errorCode: "ACTION_FORBIDDEN",
  })
  respond({ code: "TEMPLATE_REVISION_CONFLICT" }, 409)
  expect(await validateTemplate(8, 13, 2)).toEqual({
    errorCode: "TEMPLATE_REVISION_CONFLICT",
  })
  fetchMock.mockRejectedValueOnce(new TypeError("lost"))
  expect(await applyTemplate(8, 13, 2, confirmation)).toEqual({
    errorCode: "REQUEST_FAILED",
    uncertain: true,
  })
  expect(fetchMock).toHaveBeenCalledTimes(3)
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

const quota = {
  used: 3,
  remaining: 1,
  limit: 5,
  resetAt: "2027-01-02T00:00:00Z",
}
const input = {
  requestId: "a8e11b5f-772e-42b5-bded-dda831e995bc",
  asset: "WTI",
  scenario: "SELL",
  content: applied,
}
const ai = "telegram-template:ai-preview"
const skip = {
  decision: "SKIP",
  reason: "NO_VISIBLE_MARKET_CONTENT",
  charged: true,
  quota,
  segments: [],
  includeChart: false,
  html: "",
}
it("checks account and independent read + preview grants before accessing quota or generating", async () => {
  for (const permissions of [[read, update], [ai]]) {
    vi.mocked(getCurrentMe).mockResolvedValue({ ...profile, permissions })
    expect(await getPreviewQuota(8)).toHaveProperty("errorCode")
    expect(await generatePreview(8, input)).toHaveProperty("errorCode")
  }
  expect(await getPreviewQuota(9)).toEqual({ errorCode: "ACCOUNT_CHANGED" })
  expect(fetchMock).not.toHaveBeenCalled()
})
it("sends the selected snapshot and UUID only, and accepts backend quota even with reservations", async () => {
  vi.mocked(getCurrentMe).mockResolvedValue({
    ...profile,
    permissions: [read, ai],
  })
  for (const patch of [
    { asset: "X" },
    { scenario: "NOW" },
    { requestId: "bad" },
  ]) {
    expect(await generatePreview(8, { ...input, ...patch })).toEqual({
      errorCode: "INVALID_INPUT",
    })
  }
  expect(fetchMock).not.toHaveBeenCalled()
  respond(quota)
  expect(await getPreviewQuota(8)).toEqual({ data: quota })
  expect(fetchMock).toHaveBeenCalledWith(
    root + "/ai-preview/quota",
    expect.objectContaining({ method: "GET", cache: "no-store" })
  )
  respond(skip)
  const extra = { ...input, workspaceId: 9 }
  expect(await generatePreview(8, extra)).toEqual({ data: skip })
  expect(fetchMock).toHaveBeenCalledWith(
    root + "/ai-preview",
    expect.objectContaining({ method: "POST" })
  )
  expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual(input)
  respond({ ...quota, remaining: -1 })
  expect(await getPreviewQuota(8)).toEqual({ errorCode: "INVALID_RESPONSE" })
  respond(skip, 422)
  expect(await generatePreview(8, input)).toEqual({
    errorCode: "INVALID_RESPONSE",
  })
  respond({ code: "PREVIEW_DUPLICATE", message: "sensitive" }, 409)
  expect(await generatePreview(8, input)).toEqual({
    errorCode: "PREVIEW_DUPLICATE",
  })
  for (const [status, reason] of [
    [429, "QUOTA_EXHAUSTED"],
    [422, "GENERATION_FAILED"],
  ] as const) {
    const data = {
      ...skip,
      decision: "FAILED",
      reason,
      charged: false,
      quota: { ...quota, remaining: 0 },
    }
    respond(data, status)
    expect(await generatePreview(8, input)).toEqual({ data })
  }
})

const remove = "telegram-template:delete"
const replace = "telegram-market-analysis-schedule:update"
const use = "telegram-template:use"
const deletion = {
  id: 13,
  revision: 3,
  name: "Gold",
  scheduleCount: 1,
  workspaceCount: 1,
  confirmation,
  schedules: [
    {
      id: 2,
      name: "Morning",
      workspaceId: 1,
      workspaceName: "Team",
      status: "DISABLED",
      currentLanguage: "en",
      currentIncludeChart: true,
      nextLanguage: "vi",
      nextIncludeChart: false,
    },
  ],
}
function grant(...permissions: string[]) {
  vi.mocked(getCurrentMe).mockResolvedValue({
    ...profile,
    permissions: [read, remove, ...permissions],
  })
}
it("inspects and deletes unused templates without schedule or edit rights", async () => {
  grant()
  const unused = {
    ...deletion,
    scheduleCount: 0,
    workspaceCount: 0,
    schedules: [],
  }
  respond(unused)
  expect(await inspectDeletion(8, 13)).toEqual({ data: unused })
  expect(fetchMock).toHaveBeenCalledWith(
    root + "/13/deletion",
    expect.objectContaining({ method: "GET" })
  )
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))
  expect(await deleteTemplate(8, 13, confirmation)).toEqual({ data: null })
  expect(fetchMock).toHaveBeenCalledWith(
    root + "/13?" + new URLSearchParams({ confirmation }),
    expect.objectContaining({ method: "DELETE" })
  )
})
it("checks deletion and replacement permissions and rejects self and invalid choices before fetch", async () => {
  expect(await inspectDeletion(8, 13)).toEqual({
    errorCode: "ACTION_FORBIDDEN",
  })
  grant(schedules)
  expect(await inspectDeletion(8, 13, "SIGNAPSE")).toEqual({
    errorCode: "ACTION_FORBIDDEN",
  })
  grant(schedules, replace)
  expect(await deleteTemplate(8, 13, confirmation, 3)).toEqual({
    errorCode: "ACTION_FORBIDDEN",
  })
  grant(schedules, replace, use)
  for (const choice of [13, 0, -1, 2.5]) {
    expect(await inspectDeletion(8, 13, choice)).toEqual({
      errorCode: "INVALID_INPUT",
    })
    expect(await deleteTemplate(8, 13, confirmation, choice)).toEqual({
      errorCode: "INVALID_INPUT",
    })
  }
  expect(await deleteTemplate(8, 13, "  ")).toEqual({
    errorCode: "INVALID_INPUT",
  })
  expect(fetchMock).not.toHaveBeenCalled()
})
it.each(["SIGNAPSE", 21] as const)(
  "binds %s to its inspected scope and requires a 204 acknowledgement",
  async (choice) => {
    grant(schedules, replace, ...(choice === "SIGNAPSE" ? [] : [use]))
    respond(deletion)
    expect(await inspectDeletion(8, 13, choice)).toEqual({ data: deletion })
    expect(fetchMock).toHaveBeenCalledWith(
      root + "/13/deletion?replacement=" + choice,
      expect.objectContaining({ method: "GET" })
    )
    respond({ code: "TEMPLATE_IMPACT_CHANGED" }, 409)
    expect(await deleteTemplate(8, 13, confirmation, choice)).toEqual({
      errorCode: "TEMPLATE_IMPACT_CHANGED",
    })
    expect(fetchMock).toHaveBeenCalledWith(
      root +
        "/13?" +
        new URLSearchParams({ replacement: String(choice), confirmation }),
      expect.objectContaining({ method: "DELETE" })
    )
    respond(null)
    expect(await deleteTemplate(8, 13, confirmation, choice)).toMatchObject({
      uncertain: true,
    })
  }
)
it("never exposes partial scopes or incomplete warnings", async () => {
  grant(schedules, replace, use)
  for (const bad of [
    { id: 22 },
    { scheduleCount: 2 },
    { workspaceCount: 0 },
    { confirmation: null },
    { schedules: [{ ...deletion.schedules[0], nextIncludeChart: null }] },
  ]) {
    respond({ ...deletion, ...bad })
    expect(await inspectDeletion(8, 13, 21)).toEqual({
      errorCode: "INVALID_RESPONSE",
    })
  }
  respond(deletion)
  expect(await inspectDeletion(8, 13)).toEqual({
    errorCode: "INVALID_RESPONSE",
  })
  grant()
  respond({
    ...deletion,
    confirmation: null,
    schedules: [
      { ...deletion.schedules[0], nextIncludeChart: null, nextLanguage: null },
    ],
  })
  expect(await inspectDeletion(8, 13)).toEqual({
    errorCode: "ACTION_FORBIDDEN",
  })
})
