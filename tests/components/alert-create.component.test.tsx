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
import { AlertSession } from "@/app/[lang]/(main)/market-charts/alerts/session"
import {
  loadAlerts,
  createAlert,
} from "@/app/[lang]/(main)/market-charts/alerts/action"
import {
  encodeCondition,
  responseSchema,
  toRow,
} from "@/app/[lang]/(main)/market-charts/alerts/contract"
import {
  operators,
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
  getCurrentWorkspaceSummary: async () => ({ id: 5 }),
  getCurrentPermissions: permissions,
}))
vi.mock("@/app/lib/i18n/provider", () => ({
  useLocalization: () => ({ locale: "en" }),
}))
const condition = encodeCondition(leaf({ operator: "touch", price: "12.00" }))
const body = { assetId: 8, name: "Original", condition }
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
  frequency: "ONLY_ONCE",
  expiration: "NEVER",
  inApp: true,
  telegram: false,
  createdDate: "2026-12-22T10:00:00Z",
  lastModifiedDate: null,
}
let rows: (typeof record)[] = []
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
            active: rows.filter((x) => x.status === "ACTIVE").length,
            limit: 5,
          }
        : rows,
    }
  })
})
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})
it("round trips all 25 operators with only their applicable fields", () => {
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
  expect((await loadAlerts(5)).kind).toBe("error")
  expect(request.mock.calls.map((x) => x[0])).toEqual([
    "/market-charts/workspaces/5/alerts",
    "/market-charts/workspaces/5/alerts/usage",
  ])
})
const button = (name: string) => screen.getByRole("button", { name })
async function start() {
  const user = userEvent.setup()
  render(
    <AlertSession
      workspaceId={5}
      symbol="SOL"
      source="Spot"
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
  await user.click(button("Price alerts"))
  await waitFor(() => expect(button("Create alert")).toBeEnabled())
  await user.click(button("Create alert"))
  fireEvent.change(screen.getByLabelText("Alert name"), {
    target: { value: "Original" },
  })
  return user
}
it("keeps a duplicate draft, confirms explicitly and rechecks quota", async () => {
  post
    .mockResolvedValueOnce({ status: 200, data: record })
    .mockResolvedValueOnce({
      status: 422,
      data: { code: "QUOTA_EXCEEDED", field: "workspaceId" },
    })
  const user = await start()
  await user.click(button("Create alert"))
  await user.click(button("View existing alert"))
  expect(await screen.findByRole("dialog")).toBeVisible()
  await user.keyboard("{Escape}")
  await user.click(button("Create anyway"))
  expect(post.mock.calls).toEqual([
    [body],
    [{ ...body, confirmDuplicate: true }],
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
  expect(submit).toBeDisabled()
  fireEvent.change(screen.getByLabelText(/Target price/), {
    target: { value: "13.45" },
  })
  expect(submit).toBeEnabled()
})
it("shows the saved alert and refreshed usage, with no preview controls", async () => {
  post.mockImplementation(() => {
    rows = [record]
    return { status: 201, data: record }
  })
  const user = await start()
  expect(screen.queryByText("Add condition")).toBeNull()
  await user.click(button("Create alert"))
  expect(await screen.findByText("Original")).toBeVisible()
  expect(screen.queryByRole("button", { name: /Pause Original/ })).toBeNull()
  rows = [{ ...record, status: "COMPLETED" }]
  expect(await loadAlerts(5)).toMatchObject({
    rows: [{ status: "completed", waiting: false }],
    usage: { active: 0 },
  })
})
