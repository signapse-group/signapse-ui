import { describe, expect, it } from "vitest"

import { en } from "@/app/lib/i18n/dictionaries/en"
import { vi } from "@/app/lib/i18n/dictionaries/vi"
import type { TemplateVariable } from "@/app/lib/telegram/templates"
import {
  variableOptions,
  applyIssues,
} from "@/app/[lang]/(main)/telegram/templates/editor/contract-labels"
import { variableIds } from "@/app/[lang]/(main)/telegram/templates/editor/catalog"

const result = { revision: 2, scheduleCount: 3, workspaceCount: 2 }
const options = {
  display: ["RAW", "NO_SLASH"],
  pattern: ["dd/MM/yyyy", "dd/MM", "yyyy-MM-dd", "dd MMM yyyy"],
  clock: ["24H", "12H"],
  seconds: ["OFF", "ON"],
  unit: ["ON", "OFF"],
  grouping: ["OFF", "ON"],
  date: ["OFF", "ON"],
  timeframe: ["H4", "D1"],
  selection: ["ALL", "NEAREST_ONE", "NEAREST_TWO"],
  layout: ["INLINE", "LINES"],
  source: ["OFF", "ON"],
  currency: ["OFF", "ON"],
  timezone: ["OFF", "ON"],
  direction: ["BOTH", "BREAKS_ABOVE", "BREAKS_BELOW"],
  icon: ["OFF", "ON"],
}

describe.each([
  ["en", en],
  ["vi", vi],
] as const)("%s template contract labels", (_, dictionary) => {
  const t = dictionary.telegramContract

  it("preserves catalog IDs including fixed fields and uses producer defaults per placement", () => {
    const variables = variableIds.map((id): TemplateVariable => ({
      id,
      type: id >= "V26" ? "AI" : "DATA",
      market: id >= "V26",
      source: "S01",
      options:
        id === "V07"
          ? { unit: ["OFF", "ON"], grouping: ["OFF", "ON"] }
          : id === "V11"
            ? { unit: ["ON", "OFF"] }
            : {},
    }))
    const mapped = variableOptions(variables, dictionary)
    expect(Object.keys(mapped)).toEqual(variableIds)
    expect(mapped.V30).toEqual([])
    expect(mapped.V07?.[0]).toEqual({
      key: "unit",
      label: t.options.unit,
      defaultValue: "OFF",
      choices: [
        { value: "OFF", label: t.choices.OFF },
        { value: "ON", label: t.choices.ON },
      ],
    })
    expect(mapped.V11?.[0].defaultValue).toBe("ON")
  })
  it("labels all published option keys and values without exposing unknown settings", () => {
    const variable: TemplateVariable = {
      id: "V01",
      type: "DATA",
      source: "S01",
      market: false,
      options: { ...options, opaque: ["ON"] },
    }
    const fields = variableOptions([variable], dictionary).V01!
    expect(fields.map((field) => field.key)).toEqual(Object.keys(options))
    const display = [
      "LABEL",
      "CODE",
      "ICON_LABEL",
      "UTC_OFFSET",
      "ZONE_NAME",
      "RANGE",
      "LOWER",
      "UPPER",
      "DATE_TIME",
      "TIME",
    ]
    const mapped = variableOptions(
      [
        {
          ...variable,
          options: {
            display,
            layout: ["PARAGRAPH", "LIST"],
            unit: ["UNKNOWN", "ON"],
            constructor: ["ON"],
          },
        },
      ],
      dictionary
    )
    expect(
      mapped.V01?.map((field) => field.choices.map((choice) => choice.value))
    ).toEqual([display, ["PARAGRAPH", "LIST"]])
  })
  it("retains the exact snapshot path and focuses the containing block, not a nested field", () => {
    const path = "configuration.blocks[12].branches[2].blocks[4].name"
    const issues = applyIssues(
      {
        ...result,
        errors: [
          { code: "NAME_TAKEN", path: "name" },
          { code: "LANGUAGE_DISABLED", path: "language" },
          { code: "AI_NAME_REQUIRED", path },
        ],
        warnings: [{ code: "LENGTH_RISK", path: "configuration.blocks" }],
      },
      dictionary
    )
    expect(issues.map((issue) => issue.target)).toEqual([
      "name",
      "language",
      "block:12",
      "body",
    ])
    expect(issues[2]).toEqual({
      path,
      target: "block:12",
      severity: "error",
      message: t.issues.AI_NAME_REQUIRED,
    })
    expect(issues[3]).toMatchObject({
      severity: "warning",
      message: t.issues.LENGTH_RISK,
    })
  })
  it("localizes all issue codes and keeps unknown errors blocking", () => {
    const codes = [
      "NAME_REQUIRED",
      "NAME_TAKEN",
      "LANGUAGE_REQUIRED",
      "LANGUAGE_DISABLED",
      "INVALID_CONFIGURATION",
      "INVALID_BLOCK",
      "INVALID_POSITION_ID",
      "INVALID_FORMAT",
      "INVALID_LINK",
      "INVALID_OPTIONS",
      "INVALID_CONDITION",
      "INVALID_FALLBACK",
      "INVALID_REFERENCE",
      "AI_REFERENCE_FORBIDDEN",
      "SOURCE_NOT_ALLOWED",
      "AI_NAME_REQUIRED",
      "AI_INSTRUCTION_REQUIRED",
      "CONFLICTING_AI_DEFINITION",
      "NO_MARKET_CONTENT",
      "FIXED_TEXT_TOO_LONG",
      "MISSING_ASSET",
      "MISSING_OVERVIEW",
      "MISSING_RISK",
      "MISSING_EVENT_NAME",
      "ALL_DYNAMIC_CONDITIONAL",
      "INSTRUCTION_CONFLICT",
      "LENGTH_RISK",
    ]
    expect(Object.keys(t.issues).sort()).toEqual(codes.sort())
    const issues = applyIssues(
      {
        ...result,
        errors: [{ code: "constructor", path: "configuration.style" }],
        warnings: [{ code: "NEW_WARNING", path: "configuration" }],
      },
      dictionary
    )
    expect(issues[0]).toMatchObject({
      severity: "error",
      target: "body",
      message: t.unknownError,
    })
    expect(issues[1]).toMatchObject({
      severity: "warning",
      target: "body",
      message: t.unknownWarning,
    })
  })
})
