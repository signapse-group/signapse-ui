import { describe, expect, it } from "vitest"

import {
  AI_TASK_TYPES,
  AiTaskConfigurationsResponseSchema,
  AiTaskOutputTokenRequestSchema,
  AiTaskSelectionRequestSchema,
} from "@/app/lib/ai-task-configurations/definitions"
import { aiTaskConfigurationReferenceSchema } from "@/app/lib/ai-provider-configs/definitions"

function taskConfiguration(task: (typeof AI_TASK_TYPES)[number]) {
  return {
    task,
    feature: "FEATURE",
    purpose: `Purpose for ${task}`,
    defaultOutputTokens: 8192,
    promptTypes: [],
    configured: false,
    selectedConnectionId: null,
    selectedProviderType: null,
    selectedModel: null,
    customOutputTokens: null,
    effectiveOutputTokens: 8192,
  }
}

describe("AI task configuration DTOs", () => {
  it("accepts the published Engine task, prompt reference and connection reference", () => {
    const engine = {
      ...taskConfiguration(AI_TASK_TYPES[0]),
      task: "SIGNAL_ENGINE_ASSESSMENT",
      feature: "SIGNAL_ENGINE",
      promptTypes: ["SIGNAL_ENGINE_ASSESSMENT"],
    }
    const catalog = [
      ...AI_TASK_TYPES.filter(
        (task) => task !== "SIGNAL_ENGINE_ASSESSMENT"
      ).map(taskConfiguration),
      engine,
    ]
    expect(AiTaskConfigurationsResponseSchema.parse(catalog)).toEqual(catalog)
    expect(
      aiTaskConfigurationReferenceSchema.parse({
        task: "SIGNAL_ENGINE_ASSESSMENT",
        model: "model-1",
      })
    ).toEqual({ task: "SIGNAL_ENGINE_ASSESSMENT", model: "model-1" })
  })

  it("requires the exact twelve distinct producer task types", () => {
    const catalog = AI_TASK_TYPES.map(taskConfiguration)
    expect(AiTaskConfigurationsResponseSchema.parse(catalog)).toEqual(catalog)
    expect(
      AiTaskConfigurationsResponseSchema.safeParse(catalog.slice(1)).success
    ).toBe(false)
    expect(
      AiTaskConfigurationsResponseSchema.safeParse([
        ...catalog.slice(1),
        catalog[0],
        catalog[0],
      ]).success
    ).toBe(false)
    expect(AI_TASK_TYPES).toHaveLength(12)
  })

  it("rejects inconsistent configured and effective-token response fields", () => {
    const configuration = taskConfiguration(AI_TASK_TYPES[0])

    expect(
      AiTaskConfigurationsResponseSchema.safeParse([
        { ...configuration, configured: true },
        ...AI_TASK_TYPES.slice(1).map(taskConfiguration),
      ]).success
    ).toBe(false)
    expect(
      AiTaskConfigurationsResponseSchema.safeParse([
        { ...configuration, effectiveOutputTokens: null },
        ...AI_TASK_TYPES.slice(1).map(taskConfiguration),
      ]).success
    ).toBe(false)
  })

  it("keeps a previously saved legacy provider selection readable", () => {
    const savedLegacySelection = {
      ...taskConfiguration("MARKET_QUESTION_UNDERSTANDING"),
      configured: true,
      selectedConnectionId: 42,
      selectedProviderType: "GROQ",
      selectedModel: "legacy-model",
    }
    const catalog = AI_TASK_TYPES.map((task) =>
      task === savedLegacySelection.task
        ? savedLegacySelection
        : taskConfiguration(task)
    )

    expect(AiTaskConfigurationsResponseSchema.parse(catalog)).toEqual(catalog)
  })

  it("keeps a model ID unchanged and accepts the published selection fields", () => {
    const request = { connectionId: 42, model: "model id" }
    expect(AiTaskSelectionRequestSchema.parse(request)).toEqual(request)
    expect(
      AiTaskSelectionRequestSchema.parse({
        ...request,
        apiKey: "not-in-the-published-request",
      })
    ).toEqual(request)
    expect(
      AiTaskSelectionRequestSchema.safeParse({
        connectionId: 42,
        model: "  \n",
      }).success
    ).toBe(false)
  })

  it("accepts a positive int32 custom limit or null to use the default", () => {
    expect(
      AiTaskOutputTokenRequestSchema.parse({ maxOutputTokens: 8192 })
    ).toEqual({
      maxOutputTokens: 8192,
    })
    expect(
      AiTaskOutputTokenRequestSchema.parse({ maxOutputTokens: null })
    ).toEqual({
      maxOutputTokens: null,
    })
    for (const maxOutputTokens of [0, -1, 1.5, 2_147_483_648]) {
      expect(
        AiTaskOutputTokenRequestSchema.safeParse({ maxOutputTokens }).success
      ).toBe(false)
    }
  })
})
