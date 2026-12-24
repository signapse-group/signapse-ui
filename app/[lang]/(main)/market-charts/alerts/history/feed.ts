import { z } from "zod"
import { eventSchema } from "./contract"

export const cursorSchema = z.number().int().nonnegative()
export const feedSchema = z.object({
  cursor: cursorSchema,
  events: z.array(eventSchema).max(50),
})
export const summarySchema = z
  .object({
    summaryId: z.uuid(),
    count: z.number().int().positive(),
    eventIds: z.array(z.uuid()).min(1),
    reservedUntil: z.iso.datetime({ offset: true }),
  })
  .refine(
    (s) => s.count === s.eventIds.length && s.count === new Set(s.eventIds).size
  )
export type Summary = z.infer<typeof summarySchema>
export const mutationSchema = z.union([
  z.strictObject({ through: cursorSchema }),
  z.strictObject({ eventId: z.uuid() }),
  z.strictObject({ summaryId: z.uuid() }),
])
export type Mutation = z.infer<typeof mutationSchema>
