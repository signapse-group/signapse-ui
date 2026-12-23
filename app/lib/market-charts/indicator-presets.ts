import { z } from "zod"
import { indicatorSchema } from "./indicators"

const id = z.number().int().positive()
const revision = z.number().int().nonnegative()
const name = z.string().trim().min(1).max(80)
const config = z.strictObject({
  schemaVersion: z.literal(1),
  indicators: z
    .array(indicatorSchema)
    .max(30)
    .refine(
      (items) =>
        new Set(items.map((i) => i.id.toLowerCase())).size === items.length
    ),
})
const preset = z.object({
  id,
  name,
  createdDate: z.iso.datetime({ offset: true }),
  lastModifiedDate: z.iso.datetime({ offset: true }),
  config,
})
export const presetSetSchema = z
  .object({
    revision,
    defaultPresetId: id.nullable(),
    presets: z.array(preset).max(20),
  })
  .refine(
    (set) =>
      set.defaultPresetId === null ||
      set.presets.some((p) => p.id === set.defaultPresetId)
  )
const meta = { expectedRevision: revision, requestId: z.uuid() }
export const mutationSchema = z.discriminatedUnion("op", [
  z.strictObject({ ...meta, op: z.literal("create"), name, config }),
  z.strictObject({ ...meta, op: z.literal("rename"), presetId: id, name }),
  z.strictObject({ ...meta, op: z.literal("update"), presetId: id, config }),
  z.strictObject({ ...meta, op: z.literal("delete"), presetId: id }),
  z.strictObject({
    ...meta,
    op: z.literal("default"),
    presetId: id.nullable(),
  }),
])
export type PresetSet = z.infer<typeof presetSetSchema>
export type Preset = PresetSet["presets"][number]
export type Mutation = z.infer<typeof mutationSchema>
export type PresetError =
  | "invalid"
  | "limit"
  | "session"
  | "denied"
  | "missing"
  | "duplicate"
  | "conflict"
  | "requestConflict"
  | "unsupported"
  | "failure"
export type PresetResult = { data: PresetSet } | { error: PresetError }
