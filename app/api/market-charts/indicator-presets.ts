"use server"
import { fetchAuthenticated, type BackendApiError } from "@/app/api/auth/action"
import { getCurrentMe } from "@/app/lib/permissions-server"
import {
  mutationSchema,
  presetSetSchema,
  type Mutation,
  type PresetResult,
  type PresetError,
} from "@/app/lib/market-charts/indicator-presets"

const root = "/market-charts/indicator-presets"
const errors: Record<string, PresetError> = {
  PRESET_INVALID: "invalid",
  PRESET_LIMIT: "limit",
  PRESET_NAME_CONFLICT: "duplicate",
  PRESET_REQUEST_ID_CONFLICT: "requestConflict",
  PRESET_REVISION_CONFLICT: "conflict",
  PRESET_SCHEMA_UNSUPPORTED: "unsupported",
  PRESET_NOT_FOUND: "missing",
}
function request(input: Mutation) {
  const { expectedRevision, requestId } = input
  const meta = { expectedRevision, requestId }
  switch (input.op) {
    case "create":
      return {
        path: root,
        method: "POST",
        body: JSON.stringify({
          ...meta,
          name: input.name,
          config: input.config,
        }),
      }
    case "rename":
    case "update":
      return {
        path: root + "/" + input.presetId,
        method: "PATCH",
        body: JSON.stringify({
          ...meta,
          ...(input.op === "rename"
            ? { name: input.name }
            : { config: input.config }),
        }),
      }
    case "default":
      return {
        path: root + "/default",
        method: "PUT",
        body: JSON.stringify({ ...meta, presetId: input.presetId }),
      }
    case "delete":
      return {
        path:
          root +
          "/" +
          input.presetId +
          "?" +
          new URLSearchParams({
            expectedRevision: String(expectedRevision),
            requestId,
          }),
        method: "DELETE",
      }
  }
}
async function run(
  path: string,
  options: RequestInit,
  attempt = 0
): Promise<PresetResult> {
  try {
    const raw = await fetchAuthenticated<unknown>(path, {
      ...options,
      cache: "no-store",
    })
    const result = presetSetSchema.safeParse(raw)
    if (!result.success) return { error: "invalid" }
    // A replay may return an older snapshot. Read the latest collection.
    if (attempt && options.method !== "GET")
      return run(root, { method: "GET" }, 1)
    return { data: result.data }
  } catch (err) {
    const { status, code, retryAfter } = err as BackendApiError
    if (status === 401) return { error: "session" }
    if (status === 403) return { error: "denied" }
    if (status === 404) return { error: "missing" }
    if (!status || status === 500 || status === 503) {
      const wait = retryAfter
        ? /^\d+$/.test(retryAfter)
          ? Number(retryAfter) * 1000
          : Date.parse(retryAfter) - Date.now()
        : 500
      if (!attempt && wait <= 3000) {
        await new Promise((resolve) => setTimeout(resolve, Math.max(0, wait)))
        return run(path, options, 1)
      }
    }
    return {
      error: code && Object.hasOwn(errors, code) ? errors[code] : "failure",
    }
  }
}
export async function indicatorPresets(
  owner: number,
  input?: Mutation
): Promise<PresetResult> {
  if (
    !Number.isSafeInteger(owner) ||
    owner <= 0 ||
    (await getCurrentMe())?.id !== owner
  )
    return { error: "session" }
  if (input === undefined) return run(root, { method: "GET" })
  const parsed = mutationSchema.safeParse(input)
  if (!parsed.success) return { error: "invalid" }
  const { path, method, body } = request(parsed.data)
  if (body && new TextEncoder().encode(body).length > 65536)
    return { error: "limit" }
  return run(path, {
    method,
    ...(body ? { body, headers: { "Content-Type": "application/json" } } : {}),
  })
}
