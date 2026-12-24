"use server"

import { z } from "zod"
import { fetchAuthenticatedWithStatus } from "@/app/api/auth/action"
import { getCurrentMe } from "@/app/lib/permissions-server"
import { canAccessMarketChartWorkbench } from "@/app/lib/market-charts/permissions"
import { TelegramFeatureSettingResponseSchema } from "@/app/lib/telegram/definitions"

const id = z.number().int().positive()
const scopeSchema = z.strictObject({ userId: id, workspaceId: id })
export type PriceScope = z.infer<typeof scopeSchema>
const target = z.object({
  id,
  displayLabel: z.string().trim().min(1),
  chatType: z.enum(["PRIVATE", "GROUP", "SUPERGROUP", "CHANNEL"]),
})
const impact = z.strictObject({
  currentDestinationId: id,
  affectedAlerts: z.number().int().nonnegative(),
  pendingRetries: z.number().int().nonnegative(),
})
const language = z.string().trim().min(1)
const change = z.union([
  z.strictObject({ enabled: z.boolean() }),
  z.strictObject({ outputLanguageIsoCode: language.nullable() }),
  z.strictObject({
    destinationId: id,
    confirmPriceAlertChange: impact.optional(),
  }),
  z.strictObject({
    destinationId: z.null(),
    enabled: z.literal(false),
    confirmPriceAlertChange: impact.optional(),
  }),
])
export type PriceChange = z.infer<typeof change>
const samples = z
  .array(
    z.object({
      type: z.enum([
        "PRICE_LEVEL",
        "PRICE_ZONE",
        "PRICE_MOVEMENT",
        "CANDLE_CLOSE",
        "COMBINED",
      ]),
      text: z.string().trim().min(1),
    })
  )
  .length(5)
  .refine((list) => new Set(list.map((x) => x.type)).size === 5)
const settingsPath = "/telegram/feature-settings"
const error = { kind: "error" } as const
const denied = { kind: "denied" } as const
async function allowed(scope: PriceScope) {
  if (!scopeSchema.safeParse(scope).success) return false
  const me = await getCurrentMe()
  return (
    me?.id === scope.userId &&
    me.currentWorkspace?.id === scope.workspaceId &&
    canAccessMarketChartWorkbench(me.permissions)
  )
}
function failure(e: unknown) {
  return e instanceof Object &&
    "status" in e &&
    [401, 403, 404].includes(Number(e.status))
    ? denied
    : error
}
function readback(workspaceId: number) {
  return TelegramFeatureSettingResponseSchema.extend({
    id,
    workspaceId: z.literal(workspaceId),
    featureKey: z.literal("PRICE_ALERT"),
    priceAlertAccessLost: z.boolean(),
    enabled: z.boolean(),
    outputLanguage: z.object({ isoCode: language }).nullable(),
    destination: target
      .extend({ status: z.enum(["ACTIVE", "DISABLED", "REMOVED"]) })
      .nullable(),
  })
    .refine(
      (s) => !s.enabled || (s.destination !== null && !s.priceAlertAccessLost)
    )
    .transform((s) => ({
      enabled: s.enabled,
      accessLost: s.priceAlertAccessLost,
      destination: s.destination,
      language: s.outputLanguage?.isoCode ?? null,
    }))
}
export async function loadPriceRoute(scope: PriceScope) {
  try {
    if (!(await allowed(scope))) return denied
    const { workspaceId } = scope
    const [settings, targets] = await Promise.all([
      fetchAuthenticatedWithStatus<unknown>(
        settingsPath + "?featureKey=PRICE_ALERT&workspaceId=" + workspaceId,
        { method: "GET", cache: "no-store" }
      ),
      fetchAuthenticatedWithStatus<unknown>(
        "/telegram/destinations/price-alerts?workspaceId=" + workspaceId,
        { method: "GET", cache: "no-store" }
      ),
    ])
    if (settings.status !== 200 || targets.status !== 200)
      return failure(settings.status !== 200 ? settings : targets)
    const [setting] = readback(workspaceId).array().max(1).parse(settings.data)
    return {
      kind: "ready",
      setting: setting ?? {
        enabled: false,
        accessLost: false,
        destination: null,
        language: null,
      },
      targets: target.array().parse(targets.data),
    } as const
  } catch (e) {
    return failure(e)
  }
}
export async function savePriceRoute(scope: PriceScope, request: PriceChange) {
  try {
    if (!(await allowed(scope))) return denied
    const patch = change.parse(request)
    const { workspaceId } = scope
    const response = await fetchAuthenticatedWithStatus<unknown>(
      settingsPath,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          featureKey: "PRICE_ALERT",
          workspaceId,
          ...patch,
        }),
      },
      [409]
    )
    if (response.status === 409 && "destinationId" in patch)
      return { kind: "impact", impact: impact.parse(response.data) } as const
    if (response.status !== 200) return failure(response)
    const setting = readback(workspaceId).parse(response.data)
    if (
      ("destinationId" in patch &&
        (setting.destination?.id ?? null) !== patch.destinationId) ||
      ("enabled" in patch && setting.enabled !== patch.enabled) ||
      ("outputLanguageIsoCode" in patch &&
        setting.language !== patch.outputLanguageIsoCode)
    )
      return error
    return { kind: "saved", setting } as const
  } catch (e) {
    return failure(e)
  }
}
export async function previewPriceRoute(
  scope: PriceScope,
  outputLanguageIsoCode: string | null
) {
  try {
    if (!(await allowed(scope))) return denied
    const query = new URLSearchParams({
      workspaceId: String(scope.workspaceId),
    })
    if (outputLanguageIsoCode !== null)
      query.set("outputLanguageIsoCode", language.parse(outputLanguageIsoCode))
    const response = await fetchAuthenticatedWithStatus<unknown>(
      settingsPath + "/price-alerts/preview?" + query,
      { method: "GET", cache: "no-store" }
    )
    if (response.status !== 200) return failure(response)
    return { kind: "ready", samples: samples.parse(response.data) } as const
  } catch (e) {
    return failure(e)
  }
}
