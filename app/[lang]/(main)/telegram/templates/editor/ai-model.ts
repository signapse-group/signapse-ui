import type { TemplateVariable } from "@/app/lib/telegram/templates"
import { record, type Block } from "./composer-value"
import { isVariableId, isAiVariable } from "./catalog"

export type AiState =
  "AVAILABLE" | "NO_EVENT" | "NO_SIGNAL" | "MISSING" | "FAILED"
export type AiNode = Record<string, Block>
export type AiIssue = {
  id: string
  reason: "reference" | "sources" | "definition"
}
const keys = ["name", "instruction", "field", "sources", "references"]
const original: Record<string, string[]> = {
  overview: ["quickView", "calendar"],
  drivers: ["keyDrivers", "price.requestedPrice"],
  risk: ["risks"],
  momentum: ["scalping", "watchPoints"],
  trend: ["technical.observations"],
  conversation: ["price.requestedPrice", "asset.name"],
}
const sourceAliases: Record<string, string> = {
  quickView: "S02",
  calendar: "S08",
  keyDrivers: "S03",
  risks: "S11",
  scalping: "S09",
  watchPoints: "S12",
  "technical.observations": "S04",
  "price.requestedPrice": "S01",
  "asset.name": "S01",
}
export function legacySources(node: AiNode) {
  const id = node.id
  if (
    typeof id !== "string" ||
    !Object.hasOwn(original, id) ||
    "field" in node ||
    "contentId" in node ||
    "references" in node ||
    JSON.stringify(node.sources) !== JSON.stringify(original[id])
  )
    return null
  return Array.from(new Set(original[id].map((s) => sourceAliases[s])))
}
export function contentKey(block: Block) {
  if (!record(block) || block.type !== "AI") return null
  const key = "contentId" in block ? block.contentId : block.id
  return typeof key === "string" && key.trim() ? key : null
}

// Traverse only positions in the published document grammar, not arbitrary
// objects embedded in metadata, conditions or unknown future block types.
function transform(blocks: Block[], visit: (node: AiNode) => Block[]): Block[] {
  function branch(node: AiNode) {
    return Array.isArray(node.blocks)
      ? { ...node, blocks: transform(node.blocks, visit) }
      : node
  }
  return blocks.flatMap((block) => {
    if (!record(block)) return [block]
    if (block.type === "AI") return visit(block)
    if (block.type !== "GROUP") return [block]
    const next = { ...branch(block) }
    if (Array.isArray(block.branches))
      next.branches = block.branches.map((b) => (record(b) ? branch(b) : b))
    if (Array.isArray(block.otherwise))
      next.otherwise = transform(block.otherwise, visit)
    return [next]
  })
}
export function indexAi(blocks: Block[]) {
  const all: AiNode[] = []
  const byKey = new Map<string, AiNode[]>()
  const positions = new Map<string, AiNode | null>()
  transform(blocks, (node) => {
    all.push(node)
    const key = contentKey(node)
    if (key) {
      const group = byKey.get(key)
      if (group) group.push(node)
      else byKey.set(key, [node])
    }
    if (typeof node.id === "string")
      positions.set(node.id, positions.has(node.id) ? null : node)
    return [node]
  })
  const owners = new Map<string, AiNode>()
  for (const [key, group] of byKey) {
    const definitions = group.filter(isDefinition)
    if (!definitions.length) continue
    const signature = JSON.stringify(definition(definitions[0]))
    if (
      definitions.every(
        (node) => JSON.stringify(definition(node)) === signature
      )
    )
      owners.set(key, definitions[0])
  }
  return { all, byKey, owners, positions }
}
export function reusableAi(blocks: Block[]) {
  return indexAi(blocks).owners
}
function definition(node: AiNode) {
  return Object.fromEntries(
    keys.filter((k) => Object.hasOwn(node, k)).map((k) => [k, node[k]])
  )
}
function isDefinition(node: AiNode) {
  return !("contentId" in node) || keys.some((k) => Object.hasOwn(node, k))
}
export function aiPosition(blocks: Block[], id: string) {
  const { positions, owners, byKey } = indexAi(blocks)
  const position = positions.get(id)
  if (!position) return null
  const key = contentKey(position)
  if (!key) return null
  const owner = owners.get(key),
    shared = byKey.get(key)
  if (!owner || !shared) return null
  return { position, key, owner, shared }
}

export function sourceSelection(node: AiNode) {
  return (
    legacySources(node) ??
    (Array.isArray(node.sources) ? node.sources : "sources" in node ? [] : null)
  )
}
export function allowedData(
  node: AiNode,
  variables: readonly TemplateVariable[]
) {
  const selected = sourceSelection(node)
  return variables.filter(
    (v) =>
      v.type === "DATA" &&
      isVariableId(v.id) &&
      !isAiVariable(v.id) &&
      /^S(0[1-9]|1[0-2])$/.test(v.source) &&
      (!selected || selected.includes(v.source))
  )
}
export function definitionIssue(
  node: AiNode,
  variables: readonly TemplateVariable[]
): AiIssue["reason"] | null {
  const sources = sourceSelection(node)
  if (
    sources &&
    (!sources.length ||
      sources.some(
        (s) => typeof s !== "string" || !/^S(0[1-9]|1[0-2])$/.test(s)
      ))
  )
    return "sources"
  const allowed = allowedData(node, variables)
  if (
    "references" in node &&
    (!Array.isArray(node.references) ||
      node.references.some((id) => !allowed.some((v) => v.id === id)))
  )
    return "reference"
  return null
}
export function aiIssues(
  blocks: Block[],
  variables: readonly TemplateVariable[]
): AiIssue[] {
  const issues: AiIssue[] = []
  const { all, owners, positions } = indexAi(blocks)
  for (const node of all) {
    const id = typeof node.id === "string" ? node.id : ""
    const owner = positions.get(id) && owners.get(contentKey(node) ?? "")
    const reason = owner ? definitionIssue(owner, variables) : "definition"
    if (reason) issues.push({ id, reason })
  }
  return issues
}
export function editAi(
  blocks: Block[],
  id: string,
  patch: Partial<
    Record<"name" | "instruction" | "sources" | "references", Block>
  >
) {
  const target = aiPosition(blocks, id)
  if (!target) return blocks
  return transform(blocks, (node) => {
    if (contentKey(node) !== target.key || !isDefinition(node)) return [node]
    const next = { ...node }
    const legacy = legacySources(node)
    if (legacy && "references" in patch) next.sources = legacy
    for (const [key, val] of Object.entries(patch)) {
      if (val === undefined) delete next[key]
      else next[key] = val
    }
    return [next]
  })
}
export function formatAi(blocks: Block[], id: string, format: string) {
  return transform(blocks, (node) => [
    node.id === id ? { ...node, format } : node,
  ])
}
export function reuseAi(blocks: Block[], id: string) {
  const key = aiPosition(blocks, id)?.key
  if (!key) return blocks
  return transform(blocks, (node) =>
    node.id === id
      ? [node, { id: crypto.randomUUID(), type: "AI", contentId: key }]
      : [node]
  )
}
// A starter can omit its name and use raw sources only at its original id.
// Transfer definition fields only, retaining the new owner's own guard and format.
function portableDefinition(owner: AiNode, legacyName: string) {
  const fields = definition(owner)
  const sources = legacySources(owner)
  if (sources) {
    fields.sources = sources
    if (typeof fields.name !== "string" || !fields.name.trim())
      fields.name = legacyName
  }
  return fields
}

export function transferAiOwners(
  previous: Block[],
  next: Block[],
  legacyName: string
): Block[] {
  const { byKey } = indexAi(next)
  const orphaned = Array.from(byKey).filter(
    ([, group]) => !group.some(isDefinition)
  )
  if (!orphaned.length) return next
  const before = indexAi(previous)
  const promote = new Map<AiNode, AiNode>()
  for (const [key, group] of orphaned) {
    const owner = before.owners.get(key)
    if (!owner) continue
    const survivor = group.find(
      (node) =>
        typeof node.id === "string" &&
        contentKey(before.positions.get(node.id) ?? null) === key
    )
    if (survivor) promote.set(survivor, portableDefinition(owner, legacyName))
  }
  if (!promote.size) return next
  return transform(next, (node) => [
    promote.has(node) ? { ...node, ...promote.get(node) } : node,
  ])
}

export function detachAi(blocks: Block[], id: string, legacyName = id) {
  const target = aiPosition(blocks, id)
  if (!target || target.shared.length < 2) return blocks
  // When detaching the defining position, promote a remaining reference so
  // all old uses still resolve without copying placement-specific formatting.
  const remaining = target.shared.filter((n) => n !== target.position)
  const promote = remaining.some(isDefinition) ? null : remaining[0]
  const fields = portableDefinition(target.owner, legacyName)
  const independentKey = crypto.randomUUID()
  // The old guard is only valid on the original, implicit starter definition.
  // Leave that position intact and reunite the other uses under their own key.
  if (target.owner === target.position && legacySources(target.owner)) {
    return transform(blocks, (node) => {
      if (node === target.owner || contentKey(node) !== target.key)
        return [node]
      return [
        {
          ...node,
          ...(node === promote ? fields : {}),
          contentId: independentKey,
        },
      ]
    })
  }
  return transform(blocks, (node) => {
    if (node === target.position)
      return [{ ...node, ...fields, contentId: independentKey }]
    if (node === promote) return [{ ...node, ...fields }]
    return [node]
  })
}
