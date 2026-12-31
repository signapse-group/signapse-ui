import { beforeEach, expect, it, vi } from "vitest"
import {
  applyTemplate,
  getTemplate,
  validateTemplate,
} from "@/app/api/telegram/templates"
import { en } from "@/app/lib/i18n/dictionaries/en"
import type {
  TemplateApplyResult,
  TemplateContent,
  TemplateDetail,
} from "@/app/lib/telegram/templates"
import {
  editorValue,
  editContent,
  fixedLength,
} from "@/app/[lang]/(main)/telegram/templates/editor/editor-content"
import { reviewTemplate } from "@/app/[lang]/(main)/telegram/templates/editor/review-template"

vi.mock("@/app/api/telegram/templates", () => ({
  applyTemplate: vi.fn(),
  getTemplate: vi.fn(),
  validateTemplate: vi.fn(),
}))

const content: TemplateContent = {
  name: "Gold",
  language: "vi",
  configuration: {
    blocks: [
      { id: "intro", type: "TEXT", text: "Xin chào 📈", marks: ["BOLD"] },
      {
        id: "signal",
        type: "AI",
        field: "V26",
        sources: ["S01"],
        references: ["V07"],
      },
    ],
    style: "Short",
    publication: { includeChart: false, linkPrevious: true, other: "keep" },
    future: { key: 1 },
  },
}
const remote: TemplateDetail = {
  id: 13,
  revision: 4,
  status: "UNPUBLISHED_CHANGES",
  lastModifiedDate: "2026-12-31T00:00:00Z",
  schedules: [],
  content,
}
const applied = {
  name: "Gold",
  language: "en",
  configuration: { blocks: [{ id: "price", type: "DATA", field: "V07" }] },
}
const review: TemplateApplyResult = {
  revision: 4,
  confirmation: "opaque token",
  scheduleCount: 3,
  workspaceCount: 2,
  errors: [],
  warnings: [{ code: "MISSING_RISK", path: "configuration.blocks" }],
  applied,
}
const context = {
  accountId: 8,
  id: 13,
  revision: 4,
  dictionary: en,
  onApplied: vi.fn(),
  onConflict: vi.fn(),
  onAccessError: vi.fn(),
}
const validate = vi.mocked(validateTemplate)
const apply = vi.mocked(applyTemplate)
const read = vi.mocked(getTemplate)
beforeEach(() => {
  vi.clearAllMocks()
  validate.mockResolvedValue({ data: review })
  read.mockResolvedValue({ data: remote })
  apply.mockResolvedValue({
    data: { ...review, confirmation: undefined, revision: 5 },
  })
})
async function confirm() {
  const result = await reviewTemplate(context)
  if (result.kind !== "ready") throw new Error("Validation should be ready")
  return result.confirm()
}

it.each([3199, 3200, 4000, 4001])(
  "counts %i fixed UTF-16 units without preview, fallback or conditional text",
  (length) => {
    expect(
      fixedLength([
        { type: "TEXT", text: "📈" },
        {
          type: "GROUP",
          blocks: [{ type: "TEXT", text: "x".repeat(length - 2) }],
        },
        { type: "DATA", field: "V07", onMissing: "TEXT", fallback: "Missing" },
        { type: "AI", instruction: "Not part of the post" },
        {
          type: "TEXT",
          text: "optional",
          condition: { operator: "PRESENT", field: "V12" },
        },
        {
          type: "GROUP",
          condition: { field: "V07", operator: "PRESENT" },
          blocks: [{ type: "TEXT", text: "one" }],
          branches: [{ blocks: [{ type: "TEXT", text: "two" }] }],
          otherwise: [{ type: "TEXT", text: "three" }],
        },
      ])
    ).toBe(length)
  }
)

it("keeps defaults local and changes only the chosen editor fields", () => {
  const blank = { name: null, language: null, configuration: null }
  expect(editorValue(blank)).toEqual({
    name: "",
    language: null,
    blocks: [],
    includeChart: true,
    linkPrevious: false,
  })
  expect(editContent(blank, { name: "Morning" })).toEqual({
    ...blank,
    name: "Morning",
  })
  const before = structuredClone(content)
  expect(editorValue(content)).toMatchObject({
    includeChart: false,
    linkPrevious: true,
  })
  const changed = editContent(content, { language: "ja", name: "" })
  expect(changed).toEqual({ ...content, language: "ja", name: null })
  expect(changed.configuration).toBe(content.configuration)
  expect(
    editContent(content, { includeChart: true, linkPrevious: false })
  ).toEqual({
    ...content,
    configuration: {
      ...content.configuration,
      publication: { includeChart: true, linkPrevious: false, other: "keep" },
    },
  })
  expect(editContent(content, { blocks: [] })).toEqual({
    ...content,
    configuration: { ...content.configuration, blocks: [] },
  })
  expect(content).toEqual(before)
})

it("requires explicit confirmation on the checked revision and defers accepting success", async () => {
  const result = await reviewTemplate(context)
  expect(validate).toHaveBeenCalledWith(8, 13, 4)
  expect(result).toMatchObject({
    kind: "ready",
    schedules: 3,
    workspaces: 2,
    warnings: [{ severity: "warning", target: "body" }],
  })
  expect(apply).not.toHaveBeenCalled()
  expect(context.onApplied).not.toHaveBeenCalled()
  if (result.kind !== "ready") throw new Error("Missing confirmation")
  const confirmed = await result.confirm()
  expect(apply.mock.calls).toEqual([[8, 13, 4, "opaque token"]])
  expect(context.onApplied).not.toHaveBeenCalled()
  if (confirmed.kind !== "applied") throw new Error("Not applied")
  confirmed.accept?.()
  expect(context.onApplied).toHaveBeenCalledWith(applied, 5, 3)
  expect(read).not.toHaveBeenCalled()
})

it.each(["validation", "422"] as const)(
  "never accepts a previous snapshot with blocking issues at %s",
  async (stage) => {
    const failure = {
      data: {
        ...review,
        confirmation: undefined,
        errors: [
          { code: "NAME_TAKEN", path: "name" },
          { code: "INVALID_OPTIONS", path: "configuration.blocks[2].options" },
        ],
      },
    }
    if (stage === "validation") validate.mockResolvedValueOnce(failure)
    else apply.mockResolvedValueOnce(failure)
    const result =
      stage === "validation" ? await reviewTemplate(context) : await confirm()
    expect(result).toMatchObject({
      kind: "invalid",
      issues: [
        { severity: "error", target: "name" },
        { severity: "error", target: "block:2" },
        { severity: "warning", target: "body" },
      ],
    })
    expect(apply).toHaveBeenCalledTimes(stage === "validation" ? 0 : 1)
    expect(context.onApplied).not.toHaveBeenCalled()
  }
)

it.each(["validation", "apply"])(
  "keeps an unavailable scope separate from a session conflict during %s",
  async (stage) => {
    const denial = { errorCode: "ACTION_FORBIDDEN" }
    if (stage === "validation") validate.mockResolvedValueOnce(denial)
    else apply.mockResolvedValueOnce(denial)
    expect(
      await (stage === "validation" ? reviewTemplate(context) : confirm())
    ).toEqual({ kind: "denied" })
    expect(apply).toHaveBeenCalledTimes(stage === "validation" ? 0 : 1)
    expect(context.onConflict).not.toHaveBeenCalled()
    expect(context.onApplied).not.toHaveBeenCalled()
  }
)

it.each(["TEMPLATE_IMPACT_CHANGED", "TEMPLATE_REVISION_CONFLICT"])(
  "reads once on %s and requires a fresh review",
  async (errorCode) => {
    apply.mockResolvedValueOnce({ errorCode })
    expect(await confirm()).toEqual({ kind: "stale" })
    expect(read.mock.calls).toEqual([[8, 13]])
    expect(context.onConflict).toHaveBeenCalledTimes(
      errorCode === "TEMPLATE_REVISION_CONFLICT" ? 1 : 0
    )
    expect(validate).toHaveBeenCalledOnce()
    expect(apply).toHaveBeenCalledOnce()
    expect(context.onApplied).not.toHaveBeenCalled()
  }
)

it("routes a provisioning 409 to account handling without reading or applying again", async () => {
  apply.mockResolvedValueOnce({ errorCode: "USER_PROVISIONING_REJECTED" })
  expect(await confirm()).toEqual({ kind: "failed" })
  expect(context.onAccessError).toHaveBeenCalledWith(
    "USER_PROVISIONING_REJECTED"
  )
  expect(read).not.toHaveBeenCalled()
  expect(context.onConflict).not.toHaveBeenCalled()
  expect(apply).toHaveBeenCalledOnce()
})

it.each([true, false])(
  "reads after a lost response and never replays apply (revision advanced %s)",
  async (advanced) => {
    if (advanced) {
      apply.mockRejectedValueOnce(new Error("offline"))
      read.mockResolvedValueOnce({
        data: { ...remote, revision: 5, status: "APPLIED" },
      })
    } else
      apply.mockResolvedValueOnce({
        errorCode: "REQUEST_FAILED",
        uncertain: true,
      })
    expect(await confirm()).toEqual({ kind: "failed" })
    expect(read.mock.calls).toEqual([[8, 13]])
    expect(context.onConflict).toHaveBeenCalledTimes(advanced ? 1 : 0)
    expect(context.onApplied).not.toHaveBeenCalled()
    expect(apply).toHaveBeenCalledOnce()
    expect(validate).toHaveBeenCalledOnce()
  }
)
