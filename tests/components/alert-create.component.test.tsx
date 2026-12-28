// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { AlertItem } from "@/app/[lang]/(main)/market-charts/alerts/manager/alert-item"
import { priceMarks } from "@/app/[lang]/(main)/market-charts/alerts/chart-alerts"
import { AlertSession } from "@/app/[lang]/(main)/market-charts/alerts/session"
import {
  loadAlerts,
  createAlert,
  transitionAlert,
  updateAlert,
  renewAlert,
  previewAlert,
} from "@/app/[lang]/(main)/market-charts/alerts/action"
import {
  newerAlert,
  conditionSchema,
  encodeRule,
  decodeRule,
  encodeCondition,
  responseSchema,
  toRow,
} from "@/app/[lang]/(main)/market-charts/alerts/contract"
import {
  operators,
  validRule,
  conditionSummary,
  leaf,
  leaves,
  signature,
} from "@/app/[lang]/(main)/market-charts/alerts/conditions/model"
const { request, permissions } = vi.hoisted(() => ({
  request: vi.fn(),
  permissions: vi.fn(),
}))
vi.mock("@/app/api/auth/action", () => ({
  fetchAuthenticatedWithStatus: request,
}))
vi.mock("@/app/lib/permissions-server", () => ({
  getCurrentMe: async () => ({ id: 99 }),
  getCurrentWorkspaceSummary: async () => ({ id: 5 }),
  getCurrentPermissions: permissions,
}))
vi.mock("@/app/lib/i18n/provider", () => ({
  useLocalization: () => ({ locale: "en" }),
}))
const condition = encodeCondition(leaf({ operator: "touch", price: "12.00" }))
const body = {
  frequency: "ONLY_ONCE" as const,
  assetId: 8,
  name: "Original",
  condition,
}
const record = {
  ...body,
  id: 100,
  workspaceId: 5,
  symbol: "SOL",
  source: "Spot",
  revision: 1,
  status: "ACTIVE",
  waitingReason: "INITIAL",
  missingAt: null,
  baseAt: null,
  basePrice: null,
  currentAt: null,
  currentPrice: null,
  frequency: "ONLY_ONCE",
  cooldownMinutes: null,
  cooldownUntil: null,
  expiration: "NEVER",
  expiresAt: null,
  inApp: true,
  telegram: false,
  createdDate: "2026-12-22T10:00:00Z",
  lastModifiedDate: null,
}
type Fixture = Omit<
  typeof record,
  | "cooldownMinutes"
  | "cooldownUntil"
  | "waitingReason"
  | "missingAt"
  | "baseAt"
  | "basePrice"
  | "currentAt"
  | "currentPrice"
> & {
  cooldownMinutes: number | null
  cooldownUntil: string | null
  waitingReason: string | null
  missingAt: string | null
  baseAt: string | null
  basePrice: number | null
  currentAt: string | null
  currentPrice: number | null
}
let rows: Fixture[] = []
const post = vi.fn()
beforeEach(() => {
  rows = []
  permissions.mockResolvedValue(["market-chart:read", "watchlist:read"])
  request.mockImplementation(async (path: string, init: RequestInit) => {
    if (init.method === "POST") return post(JSON.parse(String(init.body)))
    return {
      status: 200,
      data: path.endsWith("/usage")
        ? {
            workspaceName: "Desk",
            over: 0,
            active: rows.filter((x) => x.status === "ACTIVE").length,
            limit: 5,
          }
        : path.endsWith("/alerts")
          ? rows
          : rows.find((row) => path.endsWith("/" + row.id)),
    }
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  cleanup()
  vi.resetAllMocks()
})
it("accepts reordered currency and impact sets without mistaking a different filter for the saved alert", async () => {
  const condition = encodeCondition(
    leaf({
      operator: "released",
      scope: "SELECTED_CURRENCIES",
      currencies: ["USD", "EUR"],
      impacts: ["HIGH", "MEDIUM"],
    })
  )
  const save = (currencies: string[], status = 201) => {
    request.mockResolvedValueOnce({
      status,
      data: {
        ...record,
        condition: { ...condition, currencies, impacts: ["MEDIUM", "HIGH"] },
      },
    })
    return createAlert(5, { ...body, condition })
  }
  expect((await save(["USD", "EUR"])).kind).toBe("created")
  expect((await save(["USD", "EUR"], 200)).kind).toBe("duplicate")
  expect((await save(["USD", "GBP"])).kind).toBe("unknown")
})
it("round trips all 32 operators with only their applicable fields", () => {
  for (const operator of Object.values(operators).flat()) {
    const item = leaf({
      operator,
      price: "8",
      lower: "7",
      upper: "10",
      change: "3",
      interval: "1h",
      unit: "price",
    })
    const payload = encodeCondition(item)
    const row = toRow(responseSchema.parse({ ...record, condition: payload }))
    expect(signature(leaves(row.rule)[0])).toBe(signature(item))
    if (operator === "closes")
      expect(payload).toEqual({
        type: "CANDLE_CLOSE",
        operator: "CLOSES",
        minutes: 60,
      })
  }
})
it("rejects foreign scope, missing permissions, invalid bounds and extra request fields", async () => {
  expect((await loadAlerts(5, undefined, 98)).kind).toBe("permission")
  expect((await createAlert(5, body, undefined, 98)).kind).toBe("permission")
  expect((await loadAlerts(6)).kind).toBe("permission")
  permissions.mockResolvedValueOnce(["market-chart:read"])
  expect((await createAlert(5, body)).kind).toBe("permission")
  expect(
    (await createAlert(5, { ...body, condition: { ...condition, lower: 1 } }))
      .kind
  ).toBe("INVALID_FIELD")
  expect(() =>
    encodeCondition(leaf({ operator: "inside", lower: "2", upper: "2" }))
  ).toThrow()
  expect(request).not.toHaveBeenCalled()
  rows = [{ ...record, workspaceId: 9 }]
  expect((await loadAlerts(5)).kind).toBe("unavailable")
  expect(request.mock.calls.map((x) => x[0])).toEqual([
    "/market-charts/workspaces/5/alerts",
    "/market-charts/workspaces/5/alerts/usage",
  ])
})
const button = (name: string) => screen.getByRole("button", { name })
async function start(source: string | null = "Spot") {
  const user = userEvent.setup()
  render(
    <AlertSession
      workspaceId={5}
      symbol="SOL"
      chartReady={!!source}
      assetId={8}
      price={12}
      precision={2}
      render={(slot) => (
        <>
          {slot.toggle}
          {slot.panel}
        </>
      )}
    />
  )
  await user.click(button("Alerts"))
  await waitFor(() => expect(button("Create alert")).toBeEnabled())
  await user.click(button("Create alert"))
  fireEvent.change(screen.getByLabelText("Alert name"), {
    target: { value: "Original" },
  })
  return user
}
const cooldown = () => screen.getByRole("combobox", { name: "Cooldown" })
it.each([
  ["Off", 0],
  ["1m", 1],
  ["5m", 5],
  ["15m", 15],
  ["1h", 60],
] as const)(
  "saves and reloads Every occurrence with %s",
  async (label, cooldownMinutes) => {
    const user = await start()
    expect(button("Only once")).toHaveAttribute("aria-pressed", "true")
    expect(screen.queryByLabelText("Cooldown")).toBeNull()
    await user.click(button("Every occurrence"))
    expect(cooldown()).toHaveTextContent("5m")
    await user.click(cooldown())
    await user.click(await screen.findByRole("option", { name: label }))
    await user.click(button("Only once"))
    expect(screen.queryByLabelText("Cooldown")).toBeNull()
    await user.click(button("Every occurrence"))
    expect(cooldown()).toHaveTextContent(label)
    expect(post).not.toHaveBeenCalled()
    const schedule = { frequency: "EVERY_OCCURRENCE", cooldownMinutes }
    post.mockImplementationOnce(() => {
      rows = [{ ...record, ...schedule, waitingReason: null }]
      return { status: 201, data: rows[0] }
    })
    await user.click(button("Create alert"))
    expect(post.mock.calls).toEqual([[{ ...body, ...schedule }]])
    expect(await screen.findByText("1 / 5")).toBeVisible()
    rows[0].cooldownUntil = cooldownMinutes ? "2026-12-24T14:00:00Z" : null
    expect(await loadAlerts(5, 100)).toMatchObject({
      kind: "ready",
      usage: { active: 1 },
      rows: [
        {
          status: "active",
          frequency: "every",
          cooldown: cooldownMinutes ? label : "off",
          cooldownUntil: rows[0].cooldownUntil ?? undefined,
        },
      ],
    })
  }
)
it.each(["frequency", "cooldownMinutes"])(
  "focuses a rejected %s and preserves the draft",
  async (field) => {
    post.mockResolvedValueOnce({
      status: 422,
      data: { code: "INVALID_FIELD", field },
    })
    const user = await start()
    await user.click(button("Every occurrence"))
    await user.click(button("Create alert"))
    const target =
      field === "frequency" ? button("Every occurrence") : cooldown()
    expect(target).toHaveFocus()
    expect(target).toHaveAttribute("aria-invalid", "true")
    expect(cooldown()).toHaveTextContent("5m")
    expect(screen.getByLabelText("Alert name")).toHaveValue("Original")
  }
)
it("changes the schedule by keyboard without submitting", async () => {
  const user = await start()
  vi.stubGlobal("PointerEvent", MouseEvent)
  button("Every occurrence").focus()
  await user.keyboard("{Enter}")
  await user.tab()
  expect(cooldown()).toHaveFocus()
  await user.keyboard("{Enter}")
  const hour = await screen.findByRole("option", { name: "1h" })
  await user.keyboard("{End}")
  await waitFor(() => expect(hour).toHaveAttribute("data-highlighted"))
  await user.keyboard("{Enter}")
  await waitFor(() => expect(cooldown()).toHaveTextContent("1h"))
  expect(post).not.toHaveBeenCalled()
})
it("omits a hidden duration and reconciles a mismatched creation", async () => {
  const user = await start()
  await user.click(button("Every occurrence"))
  await user.click(button("Only once"))
  rows = [{ ...record, frequency: "EVERY_OCCURRENCE", cooldownMinutes: 5 }]
  post.mockResolvedValueOnce({ status: 201, data: rows[0] })
  await user.click(button("Create alert"))
  await user.click(button("Check saved alerts"))
  expect(post.mock.calls).toEqual([[body]])
  expect(button("Only once")).toHaveAttribute("aria-pressed", "true")
})
it("rejects incompatible timing fields", async () => {
  expect((await createAlert(5, { ...body, cooldownMinutes: 5 })).kind).toBe(
    "INVALID_FIELD"
  )
  expect(request).not.toHaveBeenCalled()
  for (const patch of [
    { cooldownMinutes: 0 },
    { frequency: "EVERY_OCCURRENCE" },
    { frequency: "EVERY_OCCURRENCE", cooldownMinutes: 30 },
    { frequency: "WHILE" },
    { cooldownUntil: "2026-12-22T10:00:00Z" },
  ])
    expect(responseSchema.safeParse({ ...record, ...patch }).success).toBe(
      false
    )
})
it("keeps a duplicate draft, confirms explicitly and rechecks quota", async () => {
  post
    .mockImplementationOnce(() => {
      rows = [record]
      return { status: 200, data: record }
    })
    .mockResolvedValueOnce({
      status: 422,
      data: { code: "QUOTA_EXCEEDED", field: "workspaceId" },
    })
  const user = await start()
  await user.click(button("Every occurrence"))
  await user.click(button("Create alert"))
  await user.click(button("View existing alert"))
  expect(await screen.findByRole("dialog")).toBeVisible()
  await user.keyboard("{Escape}")
  await user.click(button("Create anyway"))
  expect(post.mock.calls).toEqual([
    [{ ...body, frequency: "EVERY_OCCURRENCE", cooldownMinutes: 5 }],
    [
      {
        ...body,
        frequency: "EVERY_OCCURRENCE",
        cooldownMinutes: 5,
        confirmDuplicate: true,
      },
    ],
  ])
  expect(screen.getByLabelText("Alert name")).toHaveValue("Original")
  expect(screen.getByText("Active alert limit reached")).toBeVisible()
})
it("reconciles an unknown write without issuing another POST", async () => {
  post.mockImplementation(() => {
    rows = [record]
    throw Error()
  })
  const user = await start()
  await user.click(button("Create alert"))
  expect(button("Create alert")).toBeDisabled()
  await user.click(button("Check saved alerts"))
  expect(await screen.findByText("Waiting for data")).toBeVisible()
  expect(screen.getByText("1 / 5")).toBeVisible()
  expect(post).toHaveBeenCalledTimes(1)
})
it("offers chart picking when a quote has no provider label", async () => {
  const user = await start(null)
  await user.click(button("Pick on chart"))
  expect(screen.queryByLabelText(/Target price/)).toBeNull()
  await user.keyboard("{Escape}")
  expect(screen.getByLabelText(/Target price/)).toHaveValue("12.00")
})

it("restores a custom draft on Escape from picking and never posts on cancel", async () => {
  const user = await start()
  await user.click(button("Pick on chart"))
  expect(screen.queryByLabelText("Alert name")).toBeNull()
  await user.keyboard("{Escape}")
  expect(screen.getByLabelText("Alert name")).toHaveValue("Original")
  expect(screen.getByLabelText(/Target price/)).toHaveValue("12.00")
  await user.click(button("Cancel"))
  expect(post).not.toHaveBeenCalled()
})
it("keeps the draft on server validation and blocks repeated submissions", async () => {
  let resolve!: (value: unknown) => void
  post.mockReturnValueOnce(
    new Promise((done) => {
      resolve = done
    })
  )
  const user = await start()
  const submit = button("Create alert")
  await user.dblClick(submit)
  expect(post).toHaveBeenCalledTimes(1)
  expect(submit.querySelector('[data-slot="spinner"]')).toBeVisible()
  resolve({
    status: 422,
    data: { code: "INVALID_FIELD", field: "condition.price" },
  })
  await waitFor(() =>
    expect(screen.getByLabelText(/Target price/)).toHaveAttribute(
      "aria-invalid",
      "true"
    )
  )
  expect(screen.getByLabelText("Alert name")).toHaveValue("Original")
  expect(screen.getByLabelText(/Target price/)).toHaveFocus()
  expect(submit).toBeDisabled()
  fireEvent.change(screen.getByLabelText(/Target price/), {
    target: { value: "13.45" },
  })
  expect(submit).toBeEnabled()
})
it("focuses and describes the invalid name after a rejection", async () => {
  post.mockResolvedValue({
    status: 422,
    data: { code: "INVALID_FIELD", field: "name" },
  })
  const user = await start()
  await user.click(button("Create alert"))
  const input = screen.getByLabelText("Alert name")
  expect(input).toHaveFocus()
  expect(input).toHaveAccessibleDescription("Check this value.")
  fireEvent.change(input, { target: { value: "" } })
  expect(input).toHaveAccessibleDescription("Enter an alert name.")
})
it.each(["create", "quota", "reconcile"])(
  "hides protected data on permission loss during %s",
  async (stage) => {
    rows = [{ ...record, name: "Previously visible" }]
    const user = await start()
    if (stage === "create") permissions.mockResolvedValue([])
    if (stage === "quota")
      post.mockImplementation(() => {
        permissions.mockResolvedValue([])
        return {
          status: 422,
          data: { code: "QUOTA_EXCEEDED", field: "workspaceId" },
        }
      })
    if (stage === "reconcile") post.mockRejectedValue(Error())
    await user.click(button("Create alert"))
    if (stage === "reconcile") {
      permissions.mockResolvedValue([])
      await user.click(button("Check saved alerts"))
    }
    expect(await screen.findByText(/You need permission/)).toBeVisible()
    expect(screen.queryByText("Previously visible")).toBeNull()
    expect(screen.queryByText("1 / 5")).toBeNull()
    expect(button("Create alert")).toBeDisabled()
  }
)
it("refreshes list and usage together after backing out of a duplicate", async () => {
  const user = await start()
  post.mockImplementationOnce(() => {
    rows = [record]
    return { status: 200, data: record }
  })
  await user.click(button("Create alert"))
  await user.click(button("Back"))
  await user.click(button("Cancel"))
  expect(await screen.findByText("1 / 5")).toBeVisible()
  expect(screen.getByText("Original")).toBeVisible()
})
it("never counts the known duplicate as a new result of a failed confirmation", async () => {
  const user = await start()
  post
    .mockImplementationOnce(() => {
      rows = [record]
      return { status: 200, data: record }
    })
    .mockRejectedValueOnce(Error())
  await user.click(button("Create alert"))
  await user.click(button("Create anyway"))
  await user.click(button("Check saved alerts"))
  expect(screen.getByLabelText("Alert name")).toHaveValue("Original")
  expect(button("Create alert")).toBeEnabled()
  expect(post).toHaveBeenCalledTimes(2)
})
it("distinguishes a failed refresh from a failed POST", async () => {
  const user = await start()
  post.mockImplementation(() => {
    request.mockRejectedValue(Error())
    return { status: 201, data: record }
  })
  await user.click(button("Create alert"))
  expect(await screen.findByText(/Alert saved/)).toBeVisible()
  expect(button("Create alert")).toBeDisabled()
})
it.each(["touch", "inside", "moves"] as const)(
  "round trips tiny decimal values for %s",
  (operator) => {
    const item = leaf({
      operator,
      price: "0.00000001",
      lower: "0.00000001",
      upper: "0.00000002",
      change: "0.00000001",
    })
    const { rule } = toRow(
      responseSchema.parse({ ...record, condition: encodeCondition(item) })
    )
    expect(validRule(rule)).toBe(true)
    expect(conditionSummary(rule, "vi")).toContain("0,00000001")
    expect(encodeCondition(leaves(rule)[0])).toEqual(encodeCondition(item))
  }
)
it("shows the saved alert and refreshed usage, with live controls", async () => {
  post.mockImplementation(() => {
    rows = [record]
    return { status: 201, data: record }
  })
  const user = await start()
  expect(screen.getByText("Add condition")).toBeVisible()
  await user.click(button("Create alert"))
  expect(await screen.findByText("Original")).toBeVisible()
  expect(screen.getByRole("button", { name: /Pause Original/ })).toBeVisible()
  rows = [{ ...record, status: "COMPLETED" }]
  expect(await loadAlerts(5)).toMatchObject({
    rows: [{ status: "completed", waiting: false }],
    usage: { active: 0 },
  })
})

const movement: Fixture = {
  ...record,
  condition: encodeCondition(
    leaf({ operator: "up", change: "2", unit: "%", interval: "5m" })
  ),
  waitingReason: "CLOSE_UNAVAILABLE",
  missingAt: "2026-01-01T09:26:00Z",
  baseAt: "2026-01-01T09:26:00Z",
  currentAt: "2026-01-01T09:31:00Z",
  currentPrice: 101,
}

it.each([
  [null, 101],
  [100, null],
  [null, null],
])("preserves only confirmed closes %s and %s", (basePrice, currentPrice) => {
  const row = toRow(
    responseSchema.parse({
      ...movement,
      basePrice,
      currentPrice,
      missingAt: basePrice ? movement.currentAt : movement.baseAt,
    })
  )
  expect(priceMarks(row.rule)).toEqual([])
  render(<AlertItem row={row} selected lang="en" onFocus={vi.fn()} />)
  expect(screen.getByText(/09:26 UTC/, { selector: "span" })).toBeVisible()
  expect(screen.getByText(/09:31 UTC/, { selector: "span" })).toBeVisible()
  expect(screen.getAllByText("Unavailable")).toHaveLength(
    basePrice || currentPrice ? 1 : 2
  )
  if (basePrice || currentPrice)
    expect(screen.getByText((basePrice ?? currentPrice) + ".00")).toBeVisible()
  expect(screen.queryByRole("progressbar")).toBeNull()
  expect(screen.queryByText(/Target price/)).toBeNull()
})
it("requires nullable keys and a real elapsed hour across midnight", () => {
  expect(
    responseSchema.safeParse({ ...record, currentAt: undefined }).success
  ).toBe(false)
  const hour = {
    ...movement,
    condition: { ...movement.condition, minutes: 60 },
    baseAt: "2025-12-31T23:31:00-09:00",
  }
  const row = toRow(responseSchema.parse(hour))
  expect(conditionSummary(row.rule, "en")).toContain("1h")
  expect(() =>
    toRow(responseSchema.parse({ ...hour, baseAt: movement.baseAt }))
  ).toThrow()
  expect(() =>
    toRow(responseSchema.parse({ ...hour, currentAt: null }))
  ).toThrow()
})
it("validates selected id, scope and revision at the authenticated boundary", async () => {
  expect((await loadAlerts(5, -1)).kind).toBe("unavailable")
  expect(request).not.toHaveBeenCalled()
  rows = [{ ...movement, revision: 2, source: "B" }]
  const detail = async (data: Fixture) => {
    request
      .mockResolvedValueOnce({ status: 200, data: rows })
      .mockResolvedValueOnce({
        status: 200,
        data: { workspaceName: "Desk", over: 0, active: 1, limit: 5 },
      })
      .mockResolvedValueOnce({ status: 200, data })
    return loadAlerts(5, 100)
  }
  expect(await detail(movement)).toMatchObject({ rows: [{ version: 2 }] })
  expect(JSON.stringify(await detail(movement))).not.toContain('"source"')
  expect(request).toHaveBeenCalledWith(
    "/market-charts/workspaces/5/alerts/100",
    { method: "GET", cache: "no-store" }
  )
  expect((await detail({ ...movement, workspaceId: 6 })).kind).toBe(
    "unavailable"
  )
  expect((await detail({ ...movement, id: 99 })).kind).toBe("unavailable")
})

function manager(workspaceId = 5) {
  return (
    <AlertSession
      key={workspaceId}
      workspaceId={workspaceId}
      assetId={8}
      symbol="SOL"
      render={(slot) => (
        <>
          {slot.toggle}
          {slot.panel}
        </>
      )}
    />
  )
}
async function refresh() {
  const before = request.mock.calls.length
  fireEvent(window, new Event("online"))
  await waitFor(() => expect(request.mock.calls.length).toBeGreaterThan(before))
}
it("recovers without losing focus, drops A on provider change and clears tracking on completion", async () => {
  rows = [movement]
  const view = render(manager())
  const user = userEvent.setup()
  await user.click(button("Alerts"))
  expect(await screen.findByText(/Confirmed close unavailable/)).toBeVisible()
  const item = button("Original")
  await user.click(item)
  expect(await screen.findByText("101.00")).toBeVisible()
  rows = [
    {
      ...movement,
      baseAt: movement.currentAt,
      basePrice: 101,
      currentAt: "2026-01-01T09:36:00Z",
      currentPrice: 102,
      waitingReason: null,
      missingAt: null,
    },
  ]
  await refresh()
  expect(await screen.findByRole("progressbar")).toHaveAttribute(
    "aria-valuenow",
    "50"
  )
  expect(screen.getByText("103.02")).toBeVisible()
  expect(screen.queryByText("Waiting for data")).toBeNull()
  expect(item).toHaveFocus()
  rows = [movement]
  await refresh()
  expect(screen.getByText("103.02")).toBeVisible()
  rows = [
    { ...movement, source: "Provider B", revision: 2, currentPrice: null },
  ]
  await refresh()
  expect(await screen.findByText("Waiting for data")).toBeVisible()
  expect(screen.queryByText(/Provider B/)).toBeNull()
  expect(screen.queryByText("101.00")).toBeNull()
  rows = [movement]
  await refresh()
  expect(screen.queryByText(/Provider B/)).toBeNull()
  rows = [{ ...movement, revision: 3, status: "COMPLETED" }]
  await refresh()
  expect(await screen.findByText("Completed")).toBeVisible()
  expect(screen.queryByText("Waiting for data")).toBeNull()
  expect(screen.queryByText("101.00")).toBeNull()
  view.rerender(manager(6))
  await user.click(button("Alerts"))
  expect(await screen.findByText(/You need permission/)).toBeVisible()
  expect(screen.queryByText("Original")).toBeNull()
})
it("clears an out-of-scope detail on 404", async () => {
  rows = [movement]
  render(manager())
  fireEvent.click(button("Alerts"))
  const item = await screen.findByRole("button", { name: "Original" })
  request
    .mockResolvedValueOnce({ status: 200, data: rows })
    .mockResolvedValueOnce({
      status: 200,
      data: { workspaceName: "Desk", over: 0, active: 1, limit: 5 },
    })
    .mockRejectedValueOnce({ status: 404 })
  fireEvent.click(item)
  expect(await screen.findByRole("alert")).toBeVisible()
  expect(screen.queryByText("Original")).toBeNull()
})
it("creates without a quote, fills the fifth slot and restores the waiting row on reload", async () => {
  rows = Array.from({ length: 4 }, (_, i) => ({
    ...record,
    id: i + 1,
    name: "Other " + i,
  }))
  post.mockImplementation(() => {
    rows = [record, ...rows]
    return { status: 201, data: record }
  })
  const view = render(manager())
  const user = userEvent.setup()
  await user.click(button("Alerts"))
  expect(await screen.findByText("4 / 5")).toBeVisible()
  await user.click(button("Create alert"))
  const input = screen.getByLabelText(/Target price/)
  await user.type(input, "12")
  await refresh()
  expect(input).toHaveFocus()
  expect(input).toHaveValue("12")
  await user.click(button("Create alert"))
  expect(await screen.findByText("5 / 5")).toBeVisible()
  expect(post).toHaveBeenCalledTimes(1)
  view.unmount()
  render(manager())
  await user.click(button("Alerts"))
  expect(await screen.findByText("Original")).toBeVisible()
  expect(screen.getAllByText("Waiting for data")).toHaveLength(5)
})

it.each([
  [403, "permission"],
  [404, "unavailable"],
] as const)(
  "never masks HTTP %i with a concurrent transport failure",
  async (status, kind) => {
    request
      .mockRejectedValueOnce(Error("network"))
      .mockRejectedValueOnce({ status: 503 })
      .mockRejectedValueOnce({ status })
    expect(await loadAlerts(5, 100)).toEqual({ kind })
  }
)

it("does not lose confirmed closes to older snapshots for the same minute", () => {
  const ready = toRow(
    responseSchema.parse({
      ...movement,
      basePrice: 100,
      waitingReason: null,
      missingAt: null,
    })
  )
  for (const record of [
    movement,
    { ...movement, currentAt: null, baseAt: null, currentPrice: null },
  ]) {
    expect(newerAlert(ready, toRow(responseSchema.parse(record)))).toBe(ready)
  }
})

it("keeps provider identifiers out of the duplicate dialog", async () => {
  rows = [record]
  post.mockResolvedValue({ status: 200, data: record })
  const user = await start()
  await user.click(button("Create alert"))
  rows = [{ ...record, source: "New source", revision: 2 }]
  await refresh()
  request.mockRejectedValue(Error("offline"))
  await user.click(button("View existing alert"))
  expect(await screen.findByRole("dialog")).not.toHaveTextContent("New source")
})

const usage = { workspaceName: "Desk", active: 5, limit: 5, over: 0 }
it("writes the whole tree, limits depth and forbids event filters and sixth leaves", () => {
  const state = leaf({ operator: "up", change: "2", not: true })
  const rule = encodeRule({
    event: leaf({ operator: "closes" }),
    logic: "AND",
    not: true,
    children: [
      { id: "nested", logic: "OR", not: true, children: [state, state, state] },
      state,
    ],
  })
  expect(encodeRule(decodeRule(rule))).toEqual(rule)
  if (rule.type !== "COMBINED") throw Error()
  for (const extra of [
    { condition },
    rule.state,
    { condition: encodeCondition(state) },
  ]) {
    expect(
      conditionSchema.safeParse({
        ...rule,
        state: { ...rule.state, children: [...rule.state.children, extra] },
      }).success
    ).toBe(false)
  }
  expect(
    conditionSchema.safeParse({
      ...rule,
      state: { logic: "OR", children: [{ condition }] },
    }).success
  ).toBe(false)
  expect(
    conditionSchema.safeParse({
      ...rule,
      state: { logic: "OR", children: [rule.state] },
    }).success
  ).toBe(false)
})
it("submits a swap as a single request, validates both workspace records and keeps expiry out of the body", async () => {
  const paused = { ...record, id: 25, status: "PAUSED" }
  const alert = {
    ...record,
    expiration: "CUSTOM",
    expiresAt: "2027-01-01T00:00:00Z",
    telegram: true,
  }
  request.mockResolvedValueOnce({ status: 201, data: { alert, paused, usage } })
  const input = {
    ...body,
    expiration: "CUSTOM" as const,
    expiresAt: alert.expiresAt,
    telegram: true,
  }
  expect(await createAlert(5, input, 25)).toMatchObject({
    kind: "created",
    row: { telegram: true },
  })
  expect(request).toHaveBeenCalledTimes(1)
  expect(request.mock.calls[0][0]).toBe(
    "/market-charts/workspaces/5/alerts/slot?pauseAlertId=25&expiration=CUSTOM&expiresAt=2027-01-01T00%3A00%3A00Z"
  )
  expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({
    ...body,
    telegram: true,
  })
  request.mockResolvedValueOnce({
    status: 201,
    data: { alert, paused: { ...paused, workspaceId: 7 }, usage },
  })
  expect(await createAlert(5, input, 25)).toEqual({ kind: "unknown" })
  request.mockResolvedValueOnce({ status: 201, data: { alert: paused, usage } })
  expect(await createAlert(5, body, "paused")).toMatchObject({
    kind: "created",
    row: { status: "paused" },
  })
  expect(request.mock.calls[2][0]).toMatch(/alerts\/slot$/)
})
it("checks revisions, expiry query, duplicate confirmation and stale rejections", async () => {
  request.mockResolvedValueOnce({
    status: 422,
    data: { code: "STALE_REVISION", field: "revision" },
  })
  expect(await updateAlert(5, 100, 1, body)).toMatchObject({
    kind: "STALE_REVISION",
  })
  expect(request.mock.calls[0][0]).toMatch(/100\?revision=1$/)
  request.mockResolvedValueOnce({ status: 409, data: { ...record, id: 101 } })
  expect(await transitionAlert(5, 100, 1, "resume")).toMatchObject({
    kind: "duplicate",
  })
  request.mockResolvedValueOnce({ status: 200, data: record })
  expect(await transitionAlert(5, 100, 1, "resume", true)).toMatchObject({
    kind: "saved",
  })
  expect(request.mock.calls[2][0]).toMatch(
    /resume\?revision=1&confirmDuplicate=true$/
  )
  request.mockResolvedValueOnce({
    status: 200,
    data: {
      alert: {
        ...record,
        status: "PAUSED",
        revision: 2,
        expiration: "ONE_DAY",
        expiresAt: "2027-01-02T10:00:00Z",
      },
      usage,
    },
  })
  expect(await renewAlert(5, 100, 1, { expiration: "ONE_DAY" })).toMatchObject({
    kind: "saved",
    row: { status: "paused", version: 2 },
  })
  expect(request.mock.calls[3][0]).toMatch(
    /renew\?revision=1&expiration=ONE_DAY$/
  )
  request.mockResolvedValueOnce({ status: 204 })
  expect(await transitionAlert(5, 100, 2, "delete")).toEqual({
    kind: "deleted",
  })
  expect(request.mock.calls[4][0]).toMatch(
    /market-charts\/workspaces\/5\/alerts\/100\?revision=2$/
  )
  expect(request.mock.calls[4][1].method).toBe("DELETE")
  request.mockResolvedValueOnce({
    status: 422,
    data: { code: "STALE_REVISION", field: "revision" },
  })
  expect(await transitionAlert(5, 100, 2, "delete")).toMatchObject({
    kind: "STALE_REVISION",
  })
  expect((await transitionAlert(6, 100, 2, "delete")).kind).toBe("permission")
  expect(request).toHaveBeenCalledTimes(6)
})
it("never displays another draft's preview or a stale revision", async () => {
  const id = crypto.randomUUID()
  for (const [draftId, revision] of [
    [id, 1],
    [crypto.randomUUID(), 2],
  ]) {
    request.mockResolvedValueOnce({
      status: 200,
      data: { draftId, revision, source: "Spot", errors: [], warnings: [] },
    })
    expect((await previewAlert(5, 8, id, 2, condition)).kind).toBe("error")
  }
  expect(request.mock.calls[0][0]).toContain(
    "/preview?assetId=8&draftId=" + id + "&revision=2"
  )
  expect(JSON.parse(request.mock.calls[0][1].body)).toEqual(condition)
})
it.each([4, 5, 6, 10])(
  "shows slot choices from the actual workspace at %i/5",
  async (active) => {
    rows = Array.from({ length: active }, (_, i) => ({
      ...record,
      id: i + 1,
      name: "Row " + i,
    }))
    const user = await start()
    if (active === 4) {
      expect(screen.getByText("4 / 5")).toBeVisible()
      return
    }
    await user.click(button("Create alert"))
    const dialog = await screen.findByRole("dialog")
    expect(dialog).toHaveTextContent("Desk")
    expect(screen.queryAllByRole("radio")).toHaveLength(active === 5 ? 5 : 0)
    await user.keyboard("{Escape}")
    expect(post).not.toHaveBeenCalled()
    expect(screen.getByLabelText("Alert name")).toHaveValue("Original")
  }
)
