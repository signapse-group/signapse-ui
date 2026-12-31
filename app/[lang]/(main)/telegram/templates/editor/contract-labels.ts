import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
import type {
  TemplateApplyResult,
  TemplateVariable,
} from "@/app/lib/telegram/templates"
import type { ApplyIssue } from "./apply"
import {
  isVariableId,
  type VariableId,
  type VariableOptionsModel,
} from "./catalog"

function label(labels: Record<string, string>, key: string) {
  return Object.hasOwn(labels, key) ? labels[key] : undefined
}

export function variableOptions(
  variables: TemplateVariable[],
  dictionary: Dictionary
): Partial<Record<VariableId, VariableOptionsModel>> {
  const t = dictionary.telegramContract
  const result: Partial<Record<VariableId, VariableOptionsModel>> = {}
  for (const { id, options } of variables) {
    if (!isVariableId(id)) continue
    result[id] = Object.entries(options).flatMap(([key, values]) => {
      const title = label(t.options, key)
      if (!title || !values.length) return []
      const choices = values.flatMap((value) => {
        const text = label(t.choices, value)
        return text ? [{ value, label: text }] : []
      })
      // Keep an unfamiliar option intact. Never promote another value to default.
      if (choices.length !== values.length) return []
      return [{ key, label: title, defaultValue: values[0], choices }]
    })
  }
  return result
}

function issueTarget(path: string) {
  if (path === "name" || path === "language") return path
  // The composer can focus the containing group even for a nested branch.
  const index = /^configuration\.blocks\[(\d+)\](?:\.|$)/.exec(path)?.[1]
  return index === undefined ? "body" : "block:" + index
}

export function applyIssues(
  result: TemplateApplyResult,
  dictionary: Dictionary
): (ApplyIssue & { path: string })[] {
  const t = dictionary.telegramContract
  return (["error", "warning"] as const).flatMap((severity) => {
    const blocking = severity === "error"
    const issues = blocking ? result.errors : result.warnings
    return issues.map(({ code, path }) => ({
      severity,
      path,
      target: issueTarget(path),
      message:
        label(t.issues, code) ?? (blocking ? t.unknownError : t.unknownWarning),
    }))
  })
}
