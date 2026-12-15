import type { KeywordPageQuery } from "@/app/lib/definitions"
import { z } from "zod"

import {
  artifactTypes,
  type ArtifactType,
} from "@/app/lib/artifacts/definitions"
import {
  marketChartDrawingDataSchema,
  marketChartDrawingResponseSchema,
  type MarketChartDrawingResponse,
} from "@/app/lib/market-charts/definitions"
import type { Dictionary } from "@/app/lib/i18n/dictionary-types"

export interface MarketConversationQuery extends KeywordPageQuery {
  assetId?: number
}

export type MarketQueryEvidenceRole =
  "PRIMARY" | "SUPPORTING" | "UPDATE" | "CONTRADICTING" | "CONTEXT"

export interface MarketQueryRequest {
  question: string
  asOfTime?: string | null
}

export interface MarketQueryEvidenceResponse {
  eventId?: number
  eventTitle?: string
  newsArticleId?: number
  newsArticleTitle?: string
  newsArticleUrl?: string
  sourceName?: string
  publishedAt?: string | null
  artifactType?: ArtifactType
  evidenceRole?: MarketQueryEvidenceRole
  evidenceConfidence?: number
  evidenceNote?: string
}

export interface MarketQueryKeyEventResponse {
  id?: number
  title?: string
  description?: string
  occurredAt?: string | null
  confidence?: number
  assetSymbols?: string[]
  themeSlugs?: string[]
}

export interface MarketQueryKeyNarrativeResponse {
  id?: number
  title?: string
  thesis?: string
  status?: string
  confidence?: number
  primaryAssetSymbol?: string
  primaryThemeSlug?: string
  supportingEventIds?: number[]
}

export interface MarketQueryResponse {
  answer?: string
  reasoningChain?: string[]
  keyEvents?: MarketQueryKeyEventResponse[]
  keyNarratives?: MarketQueryKeyNarrativeResponse[]
  assetsConsidered?: string[]
  confidence?: number
  limitations?: string[]
  evidence?: MarketQueryEvidenceResponse[]
}

export type MarketChatMessageRole = "USER" | "ASSISTANT"
export type MarketChatMessageStatus = "COMPLETED" | "FAILED"

export interface CreateMarketConversationRequest {
  title: string
}

export interface MarketConversationSummaryResponse {
  id?: number
  title?: string
  workspaceId?: number
  assetId?: number
  createdDate?: string
  lastModifiedDate?: string
}

export type IdentifiedMarketConversationSummaryResponse =
  MarketConversationSummaryResponse & { id: number }

export interface MarketChatMessageResponse {
  id: number
  role: MarketChatMessageRole
  status: MarketChatMessageStatus
  content: string | null
  failureReason: string | null
  createdDate?: string
}

export interface MarketConversationChartContext {
  workspaceId: number
  assetId: number
  timeframe: string
  visibleFrom?: string | null
  visibleTo?: string | null
  sourceTabId?: string | null
  visibleDrawingReferences?: MarketConversationDrawingReference[] | null
  selectedDrawingReference?: MarketConversationDrawingReference | null
  mostRecentHandDrawnReference?: MarketConversationDrawingReference | null
  drawingSetRevision?: number | null
}

export interface MarketConversationDrawingReference {
  drawingId: string
  version: number
}

export type MarketConversationDrawingSnapshot = Pick<
  MarketConversationChartContext,
  | "visibleDrawingReferences"
  | "selectedDrawingReference"
  | "mostRecentHandDrawnReference"
  | "drawingSetRevision"
>

export const marketConversationDrawingReferenceSchema = z.object({
  drawingId: z.string().uuid(),
  version: z.number().int().positive(),
}) satisfies z.ZodType<MarketConversationDrawingReference>

export const marketConversationDrawingSnapshotSchema = z.object({
  visibleDrawingReferences: z
    .array(marketConversationDrawingReferenceSchema)
    .max(200)
    .nullish(),
  selectedDrawingReference: marketConversationDrawingReferenceSchema.nullish(),
  mostRecentHandDrawnReference:
    marketConversationDrawingReferenceSchema.nullish(),
  drawingSetRevision: z.number().int().nonnegative().nullish(),
}) satisfies z.ZodType<MarketConversationDrawingSnapshot>

export interface MarketConversationTargetChart {
  workspaceId: number
  assetId: number
  assetSymbol: string
  timeframe: string
}

export interface MarketConversationCandidateLink {
  label: string
  drawingId: string
  version: number
  drawingType: string
  anchors: { timestamp: number; price: number }[]
  style: MarketChartDrawingResponse["data"]["style"]
  source: "USER_DRAWN" | "AI_GENERATED" | "UNKNOWN"
  priceAtTime: { timestamp: number; price: number } | null
}

export interface MarketConversationChartInspectionResult {
  targetChart: MarketConversationTargetChart | null
  drawingSetRevision: number | null
  status: "MATCHED" | "NO_MATCH" | "DELETED" | "UNVERIFIABLE"
  selection:
    | "ALL"
    | "VISIBLE"
    | "SELECTED"
    | "RECENT_MANUAL"
    | "RECENT_AI"
    | "PREVIOUS_CANDIDATE"
  candidates: MarketConversationCandidateLink[]
  selectedCandidateLabel: string | null
  totalCount: number
  unreadCount: number
  deletedLabels: string[]
  nextOffset: number | null
}

export interface MarketConversationDrawingResult {
  targetChart: MarketConversationTargetChart
  analysisTimeframe: string | null
  analysisFrom: string | null
  analysisTo: string | null
  savedDrawings: MarketChartDrawingResponse[]
  notDrawn: { part: string; reason: string }[]
}

export interface MarketConversationDetailResponse extends MarketConversationSummaryResponse {
  messages: MarketChatMessageResponse[]
}

export interface MarketConversationMessagePageResponse {
  content: MarketChatMessageResponse[]
  stoppedTurns: MarketConversationStoppedTurnResponse[]
  hasMore: boolean
  nextBeforeMessageId: number | null
}

export interface MarketConversationStoppedTurnResponse {
  submissionId: number
  userMessageId: number
  assistantMessageId: number
  progress: MarketConversationTurnProgressStepResponse[]
}

export interface SubmitMarketConversationMessageRequest {
  message: string
  asOfTime?: string | null
  chartContext?: MarketConversationChartContext | null
}

export interface SubmitMarketConversationMessageResponse {
  userMessage: MarketChatMessageResponse
  assistantMessage: MarketChatMessageResponse
  drawingResult?: MarketConversationDrawingResult
  chartInspectionResult?: MarketConversationChartInspectionResult
}

export interface MarketConversationTurnAcceptedResponse {
  submissionId: number
  userMessage: MarketChatMessageResponse
  expiresAt: string
  eventsUrl: string
}

export type MarketConversationTurnStatus = "RESERVED" | "COMPLETED" | "FAILED"

export interface MarketConversationTurnCurrentResponse {
  submissionId: number
  status: MarketConversationTurnStatus
  expiresAt: string
  userMessage: MarketChatMessageResponse
  assistantMessage?: MarketChatMessageResponse
  drawingResult?: MarketConversationDrawingResult
  chartInspectionResult?: MarketConversationChartInspectionResult
  progress: MarketConversationTurnProgressStepResponse[]
  eventsUrl: string
}

export type MarketConversationTurnProgressStepType = "UNDERSTANDING" | "TOOL"

export type MarketConversationTurnProgressStatus =
  "IN_PROGRESS" | "COMPLETED" | "FAILED"

export interface MarketConversationTurnProgressStepResponse {
  stepId?: string
  sequenceNumber?: number
  stepType?: MarketConversationTurnProgressStepType
  status?: MarketConversationTurnProgressStatus
  publicMessage?: string
  createdDate?: string
  lastModifiedDate?: string | null
}

export function getMarketQueryRequestSchema(dictionary: Dictionary) {
  return z.object({
    question: z.string().trim().min(1, dictionary.marketQuery.questionRequired),
    asOfTime: z.string().datetime({ offset: true }).nullish(),
  }) satisfies z.ZodType<MarketQueryRequest>
}

export const marketQueryEvidenceResponseSchema = z.object({
  eventId: z.number().int().optional(),
  eventTitle: z.string().optional(),
  newsArticleId: z.number().int().optional(),
  newsArticleTitle: z.string().optional(),
  newsArticleUrl: z.string().optional(),
  sourceName: z.string().optional(),
  publishedAt: z.string().nullish(),
  artifactType: z.enum(artifactTypes).optional(),
  evidenceRole: z
    .enum(["PRIMARY", "SUPPORTING", "UPDATE", "CONTRADICTING", "CONTEXT"])
    .optional(),
  evidenceConfidence: z.number().optional(),
  evidenceNote: z.string().optional(),
}) satisfies z.ZodType<MarketQueryEvidenceResponse>

export const marketQueryKeyEventResponseSchema = z.object({
  id: z.number().int().optional(),
  title: z.string().optional(),
  description: z.string().optional(),
  occurredAt: z.string().nullish(),
  confidence: z.number().optional(),
  assetSymbols: z.array(z.string()).optional(),
  themeSlugs: z.array(z.string()).optional(),
}) satisfies z.ZodType<MarketQueryKeyEventResponse>

export const marketQueryKeyNarrativeResponseSchema = z.object({
  id: z.number().int().optional(),
  title: z.string().optional(),
  thesis: z.string().optional(),
  status: z.string().optional(),
  confidence: z.number().optional(),
  primaryAssetSymbol: z.string().optional(),
  primaryThemeSlug: z.string().optional(),
  supportingEventIds: z.array(z.number().int()).optional(),
}) satisfies z.ZodType<MarketQueryKeyNarrativeResponse>

export const marketQueryResponseSchema = z.object({
  answer: z.string().optional(),
  reasoningChain: z.array(z.string()).optional(),
  keyEvents: z.array(marketQueryKeyEventResponseSchema).optional(),
  keyNarratives: z.array(marketQueryKeyNarrativeResponseSchema).optional(),
  assetsConsidered: z.array(z.string()).optional(),
  confidence: z.number().optional(),
  limitations: z.array(z.string()).optional(),
  evidence: z.array(marketQueryEvidenceResponseSchema).optional(),
}) satisfies z.ZodType<MarketQueryResponse>

const nullableStringSchema = z.string().nullable()
const nullableNumberSchema = z.number().int().nullable()

export function getCreateMarketConversationSchema(dictionary: Dictionary) {
  return z.object({
    title: z
      .string()
      .trim()
      .min(1, dictionary.marketConversations.titleRequired),
  }) satisfies z.ZodType<CreateMarketConversationRequest>
}

export function getSubmitMarketConversationMessageSchema(
  dictionary: Dictionary
) {
  return z
    .object({
      message: z
        .string()
        .trim()
        .min(1, dictionary.marketConversations.messageRequired),
      asOfTime: z.string().datetime({ offset: true }).nullish(),
      chartContext: marketConversationChartContextSchema.nullish(),
    })
    .superRefine((request, context) => {
      const chartContext = request.chartContext
      if (chartContext == null) return

      const hasVisibleFrom = chartContext.visibleFrom !== undefined
      const hasVisibleTo = chartContext.visibleTo !== undefined
      if (hasVisibleFrom !== hasVisibleTo) {
        context.addIssue({
          code: "custom",
          path: ["chartContext", "visibleFrom"],
          message: dictionary.marketConversations.validationInvalid,
        })
      }
    }) satisfies z.ZodType<SubmitMarketConversationMessageRequest>
}

export const marketConversationChartContextSchema = z.object({
  workspaceId: z.number().int().positive(),
  assetId: z.number().int().positive(),
  timeframe: z.string().min(1),
  visibleFrom: z.string().datetime({ offset: true }).nullish(),
  visibleTo: z.string().datetime({ offset: true }).nullish(),
  sourceTabId: z.string().max(128).nullish(),
  ...marketConversationDrawingSnapshotSchema.shape,
}) satisfies z.ZodType<MarketConversationChartContext>

export const marketConversationDrawingResultSchema = z.object({
  targetChart: z.object({
    workspaceId: z.number().int().positive(),
    assetId: z.number().int().positive(),
    assetSymbol: z.string().min(1),
    timeframe: z.string().min(1),
  }),
  analysisTimeframe: z.string().min(1).nullable(),
  analysisFrom: z.string().datetime({ offset: true }).nullable(),
  analysisTo: z.string().datetime({ offset: true }).nullable(),
  savedDrawings: z.array(marketChartDrawingResponseSchema),
  notDrawn: z.array(z.object({ part: z.string(), reason: z.string() })),
}) satisfies z.ZodType<MarketConversationDrawingResult>

const marketConversationCandidateLinkSchema = z.object({
  label: z.string(),
  drawingId: z.string().uuid(),
  version: z.number().int().positive(),
  drawingType: z.string(),
  anchors: z.array(
    z.object({ timestamp: z.number().int(), price: z.number().finite() })
  ),
  style: marketChartDrawingDataSchema.shape.style,
  source: z.enum(["USER_DRAWN", "AI_GENERATED", "UNKNOWN"]),
  priceAtTime: z
    .object({ timestamp: z.number().int(), price: z.number().finite() })
    .nullable(),
}) satisfies z.ZodType<MarketConversationCandidateLink>

const marketConversationChartInspectionResultSchema = z.object({
  targetChart: z
    .object({
      workspaceId: z.number().int().positive(),
      assetId: z.number().int().positive(),
      assetSymbol: z.string().min(1),
      timeframe: z.string().min(1),
    })
    .nullable(),
  drawingSetRevision: z.number().int().nullable(),
  status: z.enum(["MATCHED", "NO_MATCH", "DELETED", "UNVERIFIABLE"]),
  selection: z.enum([
    "ALL",
    "VISIBLE",
    "SELECTED",
    "RECENT_MANUAL",
    "RECENT_AI",
    "PREVIOUS_CANDIDATE",
  ]),
  candidates: z.array(marketConversationCandidateLinkSchema),
  selectedCandidateLabel: z.string().nullable(),
  totalCount: z.number().int(),
  unreadCount: z.number().int(),
  deletedLabels: z.array(z.string()),
  nextOffset: z.number().int().nullable(),
}) satisfies z.ZodType<MarketConversationChartInspectionResult>

export function getSubmitMarketConversationIdempotencyKeySchema(
  dictionary: Dictionary
) {
  return z
    .string()
    .trim()
    .min(1, dictionary.marketConversations.idempotencyKeyInvalid)
    .max(
      255,
      dictionary.marketConversations.idempotencyKeyInvalid
    ) satisfies z.ZodType<string>
}

export const marketChatMessageResponseSchema = z
  .object({
    id: z.number().int(),
    role: z.enum(["USER", "ASSISTANT"]),
    status: z.enum(["COMPLETED", "FAILED"]),
    content: nullableStringSchema,
    failureReason: nullableStringSchema,
    createdDate: z.string().optional(),
  })
  .superRefine((message, context) => {
    if (message.status === "COMPLETED") {
      if (!message.content?.trim()) {
        context.addIssue({
          code: "custom",
          path: ["content"],
          message: "Completed messages must include readable content.",
        })
      }

      if (message.failureReason !== null) {
        context.addIssue({
          code: "custom",
          path: ["failureReason"],
          message: "Completed messages cannot include a failure reason.",
        })
      }

      return
    }

    if (message.role !== "ASSISTANT") {
      context.addIssue({
        code: "custom",
        path: ["status"],
        message: "Only assistant messages can fail.",
      })
    }

    if (message.content !== null) {
      context.addIssue({
        code: "custom",
        path: ["content"],
        message: "Failed messages cannot include answer content.",
      })
    }

    if (!message.failureReason?.trim()) {
      context.addIssue({
        code: "custom",
        path: ["failureReason"],
        message: "Failed assistant messages must include a reason.",
      })
    }
  }) satisfies z.ZodType<MarketChatMessageResponse>

export const marketConversationSummaryResponseSchema = z.object({
  id: z.number().int().optional(),
  title: z.string().optional(),
  workspaceId: z.number().int().optional(),
  assetId: z.number().int().optional(),
  createdDate: z.string().optional(),
  lastModifiedDate: z.string().optional(),
}) satisfies z.ZodType<MarketConversationSummaryResponse>

export const marketConversationDetailResponseSchema =
  marketConversationSummaryResponseSchema.extend({
    messages: z.array(marketChatMessageResponseSchema),
  }) satisfies z.ZodType<MarketConversationDetailResponse>

export const submitMarketConversationMessageResponseSchema = z.object({
  userMessage: marketChatMessageResponseSchema,
  assistantMessage: marketChatMessageResponseSchema,
  drawingResult: marketConversationDrawingResultSchema.optional(),
  chartInspectionResult:
    marketConversationChartInspectionResultSchema.optional(),
}) satisfies z.ZodType<SubmitMarketConversationMessageResponse>

export const marketConversationTurnAcceptedResponseSchema = z
  .object({
    submissionId: z.number().int().positive(),
    userMessage: marketChatMessageResponseSchema,
    expiresAt: z.string().datetime({ offset: true }),
    eventsUrl: z.string().min(1),
  })
  .superRefine((turn, context) => {
    if (turn.userMessage.role !== "USER") {
      context.addIssue({
        code: "custom",
        path: ["userMessage", "role"],
        message: "Accepted turns must include a user message.",
      })
    }
  }) satisfies z.ZodType<MarketConversationTurnAcceptedResponse>

export const marketConversationTurnProgressStepResponseSchema = z.object({
  stepId: z.string().optional(),
  sequenceNumber: z.number().int().optional(),
  stepType: z.enum(["UNDERSTANDING", "TOOL"]).optional(),
  status: z.enum(["IN_PROGRESS", "COMPLETED", "FAILED"]).optional(),
  publicMessage: z.string().optional(),
  createdDate: z.string().optional(),
  lastModifiedDate: z.string().nullish(),
}) satisfies z.ZodType<MarketConversationTurnProgressStepResponse>

const stoppedTurnProgressStepSchema =
  marketConversationTurnProgressStepResponseSchema.extend({
    stepId: z.string(),
    sequenceNumber: z.number().int(),
    stepType: z.enum(["UNDERSTANDING", "TOOL"]),
    status: z.enum(["IN_PROGRESS", "COMPLETED", "FAILED"]),
    publicMessage: z.string(),
    createdDate: z.string(),
    lastModifiedDate: z.string().nullable(),
  })

export const marketConversationMessagePageResponseSchema = z
  .object({
    content: z.array(marketChatMessageResponseSchema),
    stoppedTurns: z.array(
      z.object({
        submissionId: z.number().int(),
        userMessageId: z.number().int(),
        assistantMessageId: z.number().int(),
        progress: z.array(stoppedTurnProgressStepSchema),
      })
    ),
    hasMore: z.boolean(),
    nextBeforeMessageId: nullableNumberSchema,
  })
  .superRefine((page, context) => {
    if (page.hasMore && page.nextBeforeMessageId == null) {
      context.addIssue({
        code: "custom",
        path: ["nextBeforeMessageId"],
        message: "A next cursor is required when more messages are available.",
      })
    }
  }) satisfies z.ZodType<MarketConversationMessagePageResponse>

export const marketConversationTurnCurrentResponseSchema = z
  .object({
    submissionId: z.number().int().positive(),
    status: z.enum(["RESERVED", "COMPLETED", "FAILED"]),
    expiresAt: z.string().datetime({ offset: true }),
    userMessage: marketChatMessageResponseSchema,
    assistantMessage: marketChatMessageResponseSchema.optional(),
    drawingResult: marketConversationDrawingResultSchema.optional(),
    chartInspectionResult:
      marketConversationChartInspectionResultSchema.optional(),
    progress: z.array(marketConversationTurnProgressStepResponseSchema),
    eventsUrl: z.string().min(1),
  })
  .superRefine((turn, context) => {
    if (
      turn.userMessage.role !== "USER" ||
      typeof turn.userMessage.content !== "string" ||
      !turn.userMessage.content.trim()
    ) {
      context.addIssue({
        code: "custom",
        path: ["userMessage"],
        message: "Current turns must include the original user question.",
      })
    }

    if (turn.status === "RESERVED" && turn.assistantMessage) {
      context.addIssue({
        code: "custom",
        path: ["assistantMessage"],
        message: "Reserved turns cannot include a saved assistant result.",
      })
    }

    if (turn.status !== "RESERVED" && !turn.assistantMessage) {
      context.addIssue({
        code: "custom",
        path: ["assistantMessage"],
        message: "Terminal turns must include the saved assistant result.",
      })
    }

    if (turn.assistantMessage) {
      if (
        turn.assistantMessage.role !== "ASSISTANT" ||
        (turn.status === "COMPLETED" &&
          turn.assistantMessage.status !== "COMPLETED") ||
        (turn.status === "FAILED" && turn.assistantMessage.status !== "FAILED")
      ) {
        context.addIssue({
          code: "custom",
          path: ["assistantMessage"],
          message: "The saved assistant result must match the turn status.",
        })
      }
    }
  }) satisfies z.ZodType<MarketConversationTurnCurrentResponse>

export const pageMarketConversationSummaryResponseSchema = z.object({
  content: z.array(marketConversationSummaryResponseSchema),
  pageable: z.object({
    pageNumber: z.number().int(),
    pageSize: z.number().int(),
    offset: z.number().int(),
    paged: z.boolean(),
    unpaged: z.boolean(),
  }),
  last: z.boolean(),
  totalElements: z.number().int(),
  totalPages: z.number().int(),
  size: z.number().int(),
  number: z.number().int(),
  first: z.boolean(),
  numberOfElements: z.number().int(),
  empty: z.boolean(),
})

export function deriveMarketConversationTitle(
  question: string,
  maxLength = 80
): string {
  const normalized = question.trim().replace(/\s+/g, " ")

  if (normalized.length <= maxLength) {
    return normalized
  }

  return `${normalized.slice(0, Math.max(1, maxLength - 3)).trimEnd()}...`
}

export function normalizeMarketConversationMessages(
  messages: readonly MarketChatMessageResponse[]
): MarketChatMessageResponse[] {
  const ordered = [...messages]
  if (
    ordered.some(
      (message) =>
        !message.createdDate || Number.isNaN(Date.parse(message.createdDate))
    )
  ) {
    return ordered
  }

  return ordered.sort((left, right) => {
    const leftDate = left.createdDate!
    const rightDate = right.createdDate!
    const timeDifference = Date.parse(leftDate) - Date.parse(rightDate)
    if (timeDifference !== 0) return timeDifference

    // Date.parse truncates sub-millisecond precision from the backend.
    const leftFraction =
      leftDate.match(/\.(\d+)(?=Z$|[+-]\d\d:\d\d$)/i)?.[1] ?? ""
    const rightFraction =
      rightDate.match(/\.(\d+)(?=Z$|[+-]\d\d:\d\d$)/i)?.[1] ?? ""
    const fractionLength = Math.max(leftFraction.length, rightFraction.length)
    const fractionDifference = leftFraction
      .padEnd(fractionLength, "0")
      .localeCompare(rightFraction.padEnd(fractionLength, "0"))
    return fractionDifference || left.id - right.id
  })
}

export function reconcileMarketConversationMessages(
  current: readonly MarketChatMessageResponse[],
  incoming: readonly MarketChatMessageResponse[]
): MarketChatMessageResponse[] {
  const messages = [...new Map(current.map((item) => [item.id, item])).values()]
  let previousIndex = -1

  for (let index = 0; index < incoming.length; index += 1) {
    const message = incoming[index]
    let position = messages.findIndex((item) => item.id === message.id)
    if (position < 0) {
      const nextIds = new Set(incoming.slice(index + 1).map((item) => item.id))
      const nextPosition = messages.findIndex(
        (item, itemIndex) => itemIndex > previousIndex && nextIds.has(item.id)
      )
      const previous = incoming[index - 1]
      const isAnswerToPrevious =
        previous?.role === "USER" &&
        message.role === "ASSISTANT" &&
        messages[previousIndex]?.id === previous.id
      position = isAnswerToPrevious
        ? previousIndex + 1
        : nextPosition < 0
          ? messages.length
          : nextPosition
      messages.splice(position, 0, message)
    } else {
      messages[position] = {
        ...message,
        createdDate: message.createdDate ?? messages[position].createdDate,
      }
      if (position <= previousIndex) {
        const [existing] = messages.splice(position, 1)
        position = previousIndex
        messages.splice(position, 0, existing)
      }
    }
    previousIndex = position
  }

  return normalizeMarketConversationMessages(messages)
}

export function getMarketQueryArtifactTypeLabels(
  dictionary: Dictionary
): Record<ArtifactType, string> {
  return dictionary.marketQuery.artifactTypes
}

export function getMarketQueryEvidenceRoleLabels(
  dictionary: Dictionary
): Record<MarketQueryEvidenceRole, string> {
  return dictionary.marketQuery.evidenceRoles
}
