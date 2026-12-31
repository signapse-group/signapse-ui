// @vitest-environment jsdom
import { useState } from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import type { TemplateVariable } from "@/app/lib/telegram/templates"
import {
  AiFields,
  WritingStyleFields,
  NewAiFields,
} from "@/app/[lang]/(main)/telegram/templates/editor/ai-fields"
import {
  aiIssues,
  aiPosition,
  allowedData,
  contentKey,
  detachAi,
  editAi,
  formatAi,
  reuseAi,
  sourceSelection,
  transferAiOwners,
  type AiState,
} from "@/app/[lang]/(main)/telegram/templates/editor/ai-model"
import type { Block } from "@/app/[lang]/(main)/telegram/templates/editor/composer-value"

const variables: TemplateVariable[] = [
  { type: "DATA", id: "V12", source: "S04", market: true, options: {} },
  { type: "DATA", id: "V07", source: "S01", market: true, options: {} },
  { type: "AI", id: "V28", source: "S04", market: true, options: {} },
]
const main = {
  id: "a",
  type: "AI",
  field: "V28",
  instruction: "H4",
  sources: ["S04"],
  references: ["V12"],
  format: "BOLD",
  condition: { field: "V01", operator: "PRESENT" },
}
const copy = { id: "b", type: "AI", contentId: "a", format: "QUOTE" }
const nested: Block[] = [
  {
    id: "group",
    type: "GROUP",
    blocks: [main],
    branches: [
      { condition: { field: "V07", operator: "PRESENT" }, blocks: [copy] },
    ],
    otherwise: [{ id: "c", type: "AI", contentId: "a" }],
  },
]
const t = en.telegramAi
afterEach(cleanup)

it("shares edits through nested branches and preserves per-position format", () => {
  const edited = editAi(nested, "b", { instruction: "updated" })
  const next = formatAi(edited, "c", "ITALIC")
  expect(aiPosition(next, "b")?.owner).toEqual({
    ...main,
    instruction: "updated",
  })
  expect(aiPosition(next, "b")?.position).toEqual(copy)
  expect(aiPosition(next, "c")?.position.format).toBe("ITALIC")
  expect(aiPosition(nested, "a")?.owner).toEqual(main)
  const reused = reuseAi(next, "c")
  expect(aiPosition(reused, "a")?.shared).toHaveLength(4)
})
it.each(["a", "b"])(
  "makes %s independent without orphaning other references",
  (id) => {
    const result = editAi(detachAi(nested, id), id, {
      name: "independent",
      instruction: "mine",
    })
    const split = aiPosition(result, id)!
    expect(split.owner).toMatchObject({
      id,
      name: "independent",
      instruction: "mine",
      sources: ["S04"],
      references: ["V12"],
    })
    expect(contentKey(split.position)).not.toBe("a")
    expect(aiPosition(result, "c")?.owner.instruction).toBe("H4")
    expect(aiPosition(result, "c")?.shared).toHaveLength(2)
    expect(aiIssues(result, variables)).toEqual([])
  }
)
it("fails closed on forbidden, removed and cross-AI references while preserving drafts", () => {
  expect(allowedData(main, variables).map((v) => v.id)).toEqual(["V12"])
  for (const id of ["V28", "V07", "deleted", "analysisTime"]) {
    const result = editAi(nested, "a", { references: [id] })
    expect(aiIssues(result, variables).map((i) => i.id)).toEqual([
      "a",
      "b",
      "c",
    ])
    expect(aiPosition(result, "b")?.owner.references).toEqual([id])
  }
  expect(aiIssues([copy], variables)).toEqual([
    { id: "b", reason: "definition" },
  ])
  expect(
    aiIssues([main, { ...copy, instruction: "different" }], variables)
  ).toHaveLength(2)
  expect(aiIssues([{ ...main, sources: [] }], variables)[0].reason).toBe(
    "sources"
  )
})
it("recognizes only exact starter aliases and preserves them when changing wording", () => {
  const starter = {
    id: "trend",
    type: "AI",
    instruction: "Intro",
    sources: ["technical.observations"],
  }
  expect(sourceSelection(starter)).toEqual(["S04"])
  expect(aiIssues([{ ...starter, id: "new" }], variables)[0].reason).toBe(
    "sources"
  )
  expect(editAi([starter], "trend", { instruction: "new" })).toEqual([
    { ...starter, instruction: "new" },
  ])
  expect(editAi([starter], "trend", { references: ["V12"] })).toEqual([
    { ...starter, sources: ["S04"], references: ["V12"] },
  ])
})
const legacyOwner = {
  id: "trend",
  type: "AI",
  instruction: "Technical note",
  condition: { field: "technical.observations", operator: "PRESENT" },
  sources: ["technical.observations"],
  format: "BOLD",
}
const legacyRef = { ...copy, contentId: "trend" }
const legacyThird = { id: "c", type: "AI", contentId: "trend" }
const legacyGroup = [legacyOwner, legacyRef, legacyThird]

it.each(["trend", "b"])(
  "keeps legacy conditions valid when detaching %s",
  (id) => {
    const result = detachAi(legacyGroup, id, en.telegramCatalog.ai)
    expect(result[0]).toEqual(legacyOwner)
    const detached = aiPosition(result, id)!
    const remaining = aiPosition(result, "c")!
    expect(detached.key).not.toBe(remaining.key)
    expect(remaining.shared).toHaveLength(2)
    expect(aiPosition(result, "b")?.owner).toMatchObject({
      id: "b",
      name: en.telegramCatalog.ai,
      instruction: "Technical note",
      sources: ["S04"],
      format: "QUOTE",
    })
    expect(aiPosition(result, "b")?.owner).not.toHaveProperty("condition")
    expect(aiIssues(result, variables)).toEqual([])
  }
)

it("promotes one surviving reference after deleting the starter, even inside a group", () => {
  const branch = {
    id: "group",
    type: "GROUP",
    blocks: [],
    otherwise: [legacyRef, legacyThird],
  }
  const result = transferAiOwners(
    [legacyOwner, branch],
    [branch],
    en.telegramCatalog.ai
  )
  expect(aiPosition(result, "c")?.owner).toEqual({
    ...legacyRef,
    name: en.telegramCatalog.ai,
    instruction: "Technical note",
    sources: ["S04"],
  })
  expect(aiPosition(result, "c")?.position).toEqual(legacyThird)
  expect(aiIssues(result, variables)).toEqual([])
  const unrelated = [{ ...legacyRef, id: "new" }]
  expect(transferAiOwners(legacyGroup, unrelated, en.telegramCatalog.ai)).toBe(
    unrelated
  )
})
it("only moves the shared definition, never the deleted position's presentation or condition", () => {
  const result = transferAiOwners([main, copy], [copy], en.telegramCatalog.ai)
  expect(result).toEqual([
    {
      ...copy,
      field: "V28",
      instruction: "H4",
      sources: ["S04"],
      references: ["V12"],
    },
  ])
})
it("warns about reviewing names and conditions before detaching a legacy reference", () => {
  render(
    <LocalizationProvider locale="en" dictionary={en}>
      <AiFields
        blocks={legacyGroup}
        positionId="b"
        variables={variables}
        onChange={vi.fn()}
        readOnly={false}
      />
    </LocalizationProvider>
  )
  expect(screen.getByText(t.legacy)).toBeVisible()
  expect(screen.getByText(t.detach)).toBeEnabled()
})
function panel(state: AiState, readOnly = false) {
  return (
    <LocalizationProvider locale="en" dictionary={en}>
      <AiFields
        blocks={nested}
        positionId="b"
        variables={variables}
        onChange={vi.fn()}
        states={{ a: state, b: "FAILED" }}
        readOnly={readOnly}
      />
    </LocalizationProvider>
  )
}
it("looks up the shared result, never substituting fallback text for failures", () => {
  const { rerender } = render(panel("MISSING"))
  expect(screen.getByText(t.missing)).toBeVisible()
  rerender(panel("FAILED", true))
  expect(screen.getByText(t.failed)).toBeVisible()
  expect(screen.queryByText(t.missing)).toBeNull()
  expect(screen.getByLabelText(t.instruction)).toHaveAttribute("readonly")
  expect(screen.getByText(t.detach)).toBeDisabled()
  for (const state of ["NO_EVENT", "NO_SIGNAL", "AVAILABLE"] as const) {
    rerender(panel(state))
    expect(screen.getByText(t.available)).toBeVisible()
  }
})
it("keeps style separate and inserts a scoped custom draft without a generation request", () => {
  const insert = vi.fn()
  function Host() {
    const [style, setStyle] = useState("")
    return (
      <LocalizationProvider locale="en" dictionary={en}>
        <WritingStyleFields
          value={style}
          onChange={setStyle}
          readOnly={false}
        />
        <NewAiFields
          blocks={nested}
          onInsert={insert}
          variables={variables}
          readOnly={false}
        />
      </LocalizationProvider>
    )
  }
  render(<Host />)
  fireEvent.change(screen.getByLabelText(t.style), {
    target: { value: "Concise" },
  })
  fireEvent.change(screen.getByLabelText(t.name), { target: { value: "Fed" } })
  fireEvent.change(screen.getByLabelText(t.instruction), {
    target: { value: "Comment on Fed decisions only" },
  })
  expect(screen.getByText(t.advanced).closest("details")).not.toHaveAttribute(
    "open"
  )
  fireEvent.click(screen.getByText(t.insert))
  expect(insert).toHaveBeenCalledWith({
    id: expect.any(String),
    type: "AI",
    name: "Fed",
    instruction: "Comment on Fed decisions only",
  })
  expect(screen.getByLabelText(t.style)).toHaveValue("Concise")
})
