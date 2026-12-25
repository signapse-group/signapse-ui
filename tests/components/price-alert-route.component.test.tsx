// @vitest-environment jsdom
import { useState } from "react"
import { act, cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { canAccessTelegramConfiguration } from "@/app/lib/telegram/permissions"
import { PriceAlertRoute } from "@/app/[lang]/(main)/telegram/price-alert-route"
import {
  loadPriceRoute,
  savePriceRoute,
  previewPriceRoute,
} from "@/app/[lang]/(main)/telegram/price-alert-action"
import {
  AlertForm,
  type AlertDraft,
} from "@/app/[lang]/(main)/market-charts/alerts/alert-form"
import { levelRule } from "@/app/[lang]/(main)/market-charts/alerts/conditions/model"

const { request, me } = vi.hoisted(() => ({ request: vi.fn(), me: vi.fn() }))
vi.mock("@/app/api/auth/action", () => ({
  fetchAuthenticatedWithStatus: request,
}))
vi.mock("@/app/lib/permissions-server", () => ({ getCurrentMe: me }))

const scope = { userId: 1, workspaceId: 7 }
const owner = {
  id: 1,
  currentWorkspace: { id: 7 },
  permissions: ["market-chart:read", "watchlist:read"],
}
const targets = ["PRIVATE", "GROUP", "SUPERGROUP", "CHANNEL"].map(
  (chatType, i) => ({
    id: i + 1,
    chatType,
    displayLabel: "Chat " + (i + 1),
    status: "ACTIVE",
  })
)
const route = {
  id: 15,
  workspaceId: 7,
  featureKey: "PRICE_ALERT",
  enabled: true,
  priceAlertAccessLost: false,
  destination: targets[0],
  outputLanguage: null,
  timezone: "UTC",
}
const impact = { currentDestinationId: 1, affectedAlerts: 7, pendingRetries: 2 }
const samples = [
  "PRICE_LEVEL",
  "PRICE_ZONE",
  "PRICE_MOVEMENT",
  "CANDLE_CLOSE",
  "COMBINED",
].map((type) => ({ type, text: "Example " + type }))
const get = (data: unknown) => ({ status: 200, data })
const settings = "/telegram/feature-settings"
const puts = () =>
  request.mock.calls
    .filter(([, options]) => options.method === "PUT")
    .map(([, options]) => JSON.parse(options.body))

beforeEach(() => {
  vi.stubGlobal("PointerEvent", MouseEvent)
  me.mockResolvedValue(owner)
  request.mockImplementation(async (url: string, options: RequestInit) => {
    if (url === settings) {
      const body = JSON.parse(String(options.body))
      if (body.destinationId && !body.confirmPriceAlertChange)
        return { status: 409, data: impact }
      return get({
        ...route,
        ...body,
        destination: targets[(body.destinationId ?? 1) - 1],
        outputLanguage: body.outputLanguageIsoCode
          ? { isoCode: body.outputLanguageIsoCode }
          : null,
      })
    }
    if (url.startsWith(settings + "/price-alerts/preview?")) return get(samples)
    if (url.startsWith(settings + "?")) return get([route])
    if (url.startsWith("/telegram/destinations/price-alerts?"))
      return get(targets)
    throw new Error("Unexpected request")
  })
})
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
  vi.unstubAllGlobals()
})
function setup() {
  render(
    <LocalizationProvider locale="en" dictionary={en}>
      <PriceAlertRoute
        scope={scope}
        languages={[{ isoCode: "vi", name: "Vietnamese" }]}
        languageCatalogError={false}
      />
    </LocalizationProvider>
  )
  return userEvent.setup()
}
it("requires both permissions and current owner/workspace for every action", async () => {
  expect(canAccessTelegramConfiguration(owner.permissions)).toBe(true)
  expect(canAccessTelegramConfiguration(["market-chart:read"])).toBe(false)
  for (const user of [
    { ...owner, id: 2 },
    { ...owner, currentWorkspace: { id: 8 } },
    { ...owner, permissions: ["market-chart:read"] },
  ]) {
    me.mockResolvedValue(user)
    expect(await loadPriceRoute(scope)).toEqual({ kind: "denied" })
    expect(await savePriceRoute(scope, { enabled: true })).toEqual({
      kind: "denied",
    })
    expect(await previewPriceRoute(scope, null)).toEqual({ kind: "denied" })
  }
  expect(request).not.toHaveBeenCalled()
})
it("only reads eligible scoped targets and refuses mismatched or unverified saves", async () => {
  expect(await loadPriceRoute(scope)).toMatchObject({
    kind: "ready",
    targets: targets.map(({ chatType }) => ({ chatType })),
  })
  expect(request.mock.calls.map(([url]) => url)).toEqual([
    settings + "?featureKey=PRICE_ALERT&workspaceId=7",
    "/telegram/destinations/price-alerts?workspaceId=7",
  ])
  request.mockResolvedValueOnce(get([{ ...route, workspaceId: 8 }]))
  expect(await loadPriceRoute(scope)).toEqual({ kind: "error" })
  request.mockResolvedValueOnce(get(route))
  expect(await savePriceRoute(scope, { enabled: false })).toEqual({
    kind: "error",
  })
  request.mockResolvedValueOnce(get(samples.slice(1)))
  expect(await previewPriceRoute(scope, null)).toEqual({ kind: "error" })
})
it("previews exactly five templates in the selected language without sending", async () => {
  const user = setup()
  await user.click(
    await screen.findByRole("combobox", { name: /Output language/ })
  )
  await user.click(
    await screen.findByRole("option", { name: "Vietnamese (vi)" })
  )
  await user.click(screen.getByRole("button", { name: "Preview messages" }))
  for (const sample of samples)
    expect(await screen.findByText(sample.text)).toBeVisible()
  expect(puts()).toEqual([
    { featureKey: "PRICE_ALERT", workspaceId: 7, outputLanguageIsoCode: "vi" },
  ])
  expect(request).toHaveBeenLastCalledWith(
    settings + "/price-alerts/preview?workspaceId=7&outputLanguageIsoCode=vi",
    { method: "GET", cache: "no-store" }
  )
  await user.keyboard("{Escape}")
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Preview messages" })
    ).toHaveFocus()
  )
})
it("retains the destination on cancel and asks again if the impact changes", async () => {
  const user = setup()
  const destination = await screen.findByRole("combobox", {
    name: /Destination/,
  })
  async function choose() {
    await user.click(destination)
    await user.clear(destination)
    await user.type(destination, "Chat 3")
    await user.click(await screen.findByRole("option", { name: /Chat 3/ }))
    expect(
      await screen.findByText(/Affected alerts · 7.*cancel · 2/)
    ).toBeVisible()
  }
  await choose()
  await user.click(screen.getByRole("button", { name: "Cancel" }))
  expect(destination).toHaveValue("Chat 1")
  expect(puts()).toHaveLength(1)
  await waitFor(() => expect(destination).toHaveFocus())
  await choose()
  const changed = { ...impact, pendingRetries: 4 }
  request.mockResolvedValueOnce({ status: 409, data: changed })
  await user.click(screen.getByRole("button", { name: "Update" }))
  expect(await screen.findByText(/cancel · 4/)).toBeVisible()
  await user.click(screen.getByRole("button", { name: "Update" }))
  await waitFor(() => expect(destination).toHaveValue("Chat 3"))
  const patch = { featureKey: "PRICE_ALERT", workspaceId: 7, destinationId: 3 }
  expect(puts()).toEqual([
    patch,
    patch,
    { ...patch, confirmPriceAlertChange: impact },
    { ...patch, confirmPriceAlertChange: changed },
  ])
})
it("shows access loss, requires manual enable and preserves the destination on disable", async () => {
  request.mockResolvedValueOnce(
    get([{ ...route, enabled: false, priceAlertAccessLost: true }])
  )
  const user = setup()
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Sending access was lost"
  )
  const toggle = screen.getByRole("switch")
  await user.click(toggle)
  await waitFor(() => expect(toggle).toBeChecked())
  expect(screen.queryByRole("alert")).toBeNull()
  await user.click(toggle)
  await user.click(await screen.findByRole("button", { name: "Disable" }))
  expect(puts()).toEqual(
    [true, false].map((enabled) => ({
      enabled,
      featureKey: "PRICE_ALERT",
      workspaceId: 7,
    }))
  )
  expect(screen.getByRole("combobox", { name: /Destination/ })).toHaveValue(
    "Chat 1"
  )
})

function Form({
  userId = 1,
  mode = "create",
}: {
  userId?: number
  mode?: "create" | "edit"
}) {
  const [draft, onChange] = useState<AlertDraft>({
    id: "7",
    name: "My alert",
    asset: "BTC",
    source: "Spot",
    mode,
    automatic: false,
    expiry: { preset: "never", local: "" },
    status: "active",
    frequency: "once",
    cooldown: "off",
    telegram: mode === "edit",
    rule: levelRule("120"),
  })
  return (
    <LocalizationProvider locale="en" dictionary={en}>
      <AlertForm
        lang="en"
        draft={draft}
        onChange={onChange}
        state="ready"
        advancedEnabled
        now={0}
        usage={{ workspace: "Desk", active: 1, limit: 5 }}
        route={{
          enabled: false,
          destination: null,
          scope: { ...scope, userId },
        }}
        onDelete={vi.fn()}
        onCreate={vi.fn()}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        onExisting={vi.fn()}
        onReload={vi.fn()}
      />
    </LocalizationProvider>
  )
}
it("keeps channel preferences through Add condition and drops the destination on owner changes", async () => {
  const user = userEvent.setup()
  const view = render(<Form />)
  expect(await screen.findByText("Chat 1")).toBeVisible()
  const checkbox = () => screen.getByRole("checkbox", { name: "Telegram" })
  expect(checkbox()).not.toBeChecked()
  await user.click(checkbox())
  await user.click(screen.getByRole("button", { name: "Add condition" }))
  expect(checkbox()).toBeChecked()
  view.rerender(<Form userId={2} />)
  expect(screen.queryByText("Chat 1")).toBeNull()
  expect(
    await screen.findByText(/Could not load the Telegram destination/)
  ).toBeVisible()
})
it("keeps Telegram checked on edit with Route off and ignores a late previous owner", async () => {
  let finish!: (value: unknown) => void
  request.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve
      })
  )
  const view = render(<Form mode="edit" />)
  await waitFor(() => expect(finish).toBeDefined())
  me.mockResolvedValue({ ...owner, id: 2 })
  request.mockResolvedValueOnce(
    get([{ ...route, enabled: false, destination: targets[1] }])
  )
  view.rerender(<Form mode="edit" userId={2} />)
  expect(await screen.findByText(/Chat 2 · Route off/)).toBeVisible()
  await act(async () => finish(get([route])))
  expect(screen.queryByText("Chat 1")).toBeNull()
  expect(screen.getByRole("checkbox", { name: "Telegram" })).toBeChecked()
})
it("links the empty configuration and disables Telegram", async () => {
  request.mockResolvedValueOnce(get([]))
  render(<Form />)
  expect(
    await screen.findByRole("link", { name: "Telegram Integration" })
  ).toHaveAttribute("href", "/en/telegram#price-alerts")
  expect(screen.getByRole("checkbox", { name: "Telegram" })).toHaveAttribute(
    "aria-disabled",
    "true"
  )
})
