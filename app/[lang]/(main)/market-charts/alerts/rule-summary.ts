import type { AppLocale } from "@/app/lib/i18n/config"
import {
  conditionSummary,
  conditionType,
  singleRule,
  type Leaf,
  type Rule,
} from "./conditions/model"
import { copy } from "./conditions/copy"

export function ruleSummary(rule: Rule, lang: AppLocale, numbered = false) {
  let n = 0
  function label(item: Leaf) {
    if (!numbered) {
      const text = conditionSummary(singleRule(item), lang)
      return conditionType(item.operator) === "marketEvent"
        ? copy[lang].marketEvent + " · " + text
        : text
    }
    return (item.not ? "NOT " : "") + "C" + ++n
  }
  function group(
    items: string[],
    logic: string,
    not: boolean,
    nested: boolean
  ) {
    const text = items.join(" " + logic + " ")
    const wrapped =
      (nested || not) && items.length > 1 ? "(" + text + ")" : text
    return not ? "NOT " + wrapped : wrapped
  }
  return [
    rule.event && label(rule.event),
    group(
      rule.children.map((item) =>
        "children" in item
          ? group(item.children.map(label), item.logic, item.not, true)
          : label(item)
      ),
      rule.logic,
      rule.not,
      !!rule.event && rule.logic === "OR"
    ),
  ]
    .filter(Boolean)
    .join(" AND ")
}
