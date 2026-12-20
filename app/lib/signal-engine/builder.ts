import { z } from "zod"
import { scope } from "@/app/lib/watch-alerts"

const id = z.uuid()
const version = z.int().nonnegative()
export const goal = z.enum(["NOTIFY", "ANALYZE", "MONITOR"])
const definition = z.object({
  name: z.string().trim().min(1).max(100),
  kind: z.enum(["SKILL", "STRATEGY"]),
  goal,
  minimum: z.number(),
  maximum: z.number(),
  skills: z.array(id).max(8),
  required: z.array(z.string()),
})
const revision = z.object({
  id,
  family: id,
  revision: version,
  definition,
  digest: z.string(),
  revoked: z.boolean().nullish(),
})
const data = z.object({
  strategy: id,
  drawing: id,
  drawingVersion: version,
  setRevision: version,
  mode: z.enum(["PINNED", "FOLLOW"]),
  buffer: z.string().nullable(),
  tolerance: z.string().nullable(),
  deadline: z.iso.datetime({ offset: true }),
  cycles: z.int().min(1).max(5),
  cooldownSeconds: version,
  margin: z.number().nonnegative(),
  destination: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .nullable(),
  language: z.enum(["en", "vi"]),
  sharedOptIn: z.boolean(),
})
const draft = z.object({
  id,
  version,
  data,
  task: id.nullish(),
  proposal: data.nullish(),
})
const action = scope.extend({
  id,
  version,
  requestId: id,
  confirmed: z.boolean(),
})
const result = z.object({
  id,
  status: z.string(),
  lower: z.string(),
  upper: z.string(),
  gap: z.string().nullish(),
  sourceGeneration: version,
  analysis: z
    .object({
      gate: z.string().nullish(),
      history: z.object({ outcome: z.string() }).nullish(),
    })
    .nullish(),
  priceHistory: z
    .object({ last: z.string().nullish(), trades: version })
    .nullish(),
})
export const reads = {
  revisions: z.array(revision),
  drafts: z.array(draft),
  candidates: z.object({
    revision: version,
    drawings: z.array(
      z.object({
        id,
        version,
        data: z.object({
          tool: z.string(),
          points: z.array(
            z.object({ price: z.union([z.string(), z.number()]) })
          ),
        }),
      })
    ),
  }),
}
export const writes = {
  revisions: [
    scope.extend({ requestId: id, parent: id.nullable(), definition }),
    revision,
  ],
  retire: [scope.extend({ revision: id, revoke: z.boolean() }), revision],
  drafts: [
    scope.extend({
      id,
      baseVersion: version,
      source: z.enum(["FORM", "ASK"]),
      data,
    }),
    draft,
  ],
  preview: [action, result],
  apply: [action, result],
} as const
export type Revision = z.infer<typeof revision>
export type Draft = z.infer<typeof draft>
export type Settings = z.infer<typeof data>
export type Result = z.infer<typeof result>
export type Candidates = z.infer<typeof reads.candidates>
