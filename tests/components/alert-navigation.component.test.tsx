// @vitest-environment jsdom
import {
  act,
  cleanup,
  renderHook,
  render,
  screen,
  fireEvent,
} from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { checkAlertAsset } from "@/app/[lang]/(main)/market-charts/alerts/watchlist"
import { useAlertNavigation } from "@/app/[lang]/(main)/market-charts/alerts/navigation"
import { filterRows } from "@/app/[lang]/(main)/market-charts/alerts/manager/model"
import { levelRule } from "@/app/[lang]/(main)/market-charts/alerts/conditions"
import type { SavedAlert } from "@/app/[lang]/(main)/market-charts/alerts/contract"

const { request, profile, limits } = vi.hoisted(() => ({
  request: vi.fn(),
  profile: vi.fn(),
  limits: vi.fn(),
}))
vi.mock("@/app/api/auth/action", () => ({
  fetchAuthenticatedWithStatus: request,
}))
vi.mock("@/app/api/user/action", () => ({ getMe: profile }))
vi.mock("@/app/api/usage-limits/action", () => ({ getUsageLimits: limits }))
const me = {
  id: 12,
  currentWorkspace: { id: 5 },
  permissions: ["market-chart:read", "watchlist:read", "watchlist:create"],
}
const empty = { status: 200, data: { content: [], number: 0, totalPages: 0 } }
const listed = {
  status: 200,
  data: { content: [{ assetId: 9 }], number: 0, totalPages: 1 },
}
const saved: SavedAlert = {
  id: "2",
  assetId: 9,
  asset: "ETH",
  name: "Test",
  source: "abc",
  rule: levelRule("100", "touch"),
  status: "paused",
  version: 1,
  telegram: false,
  cooldown: "off",
  frequency: "once",
}
const local = { ...saved, id: "3", assetId: 8 }
function setup() {
  const options = {
    lang: "en" as const,
    workspaceId: 5,
    userId: 12,
    assetId: 8,
    onNavigate: vi.fn(),
    select: vi.fn(),
    denyAccess: vi.fn(),
    rows: [saved, local],
    usage: { workspace: "US", active: 5, limit: 5 },
  }
  return { ...renderHook(() => useAlertNavigation(options)), ...options }
}
beforeEach(() => {
  profile.mockResolvedValue(me)
})
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})
it("keeps duplicate symbols distinct and ignores stale chart selections", async () => {
  const { result, select, onNavigate, rows } = setup()
  expect(
    filterRows(rows, { asset: "ETH", assetId: 9, status: "paused" })
  ).toEqual([saved])
  let resolve!: (value: typeof listed) => void
  request.mockImplementationOnce(
    () =>
      new Promise((done) => {
        resolve = done
      })
  )
  let previous!: Promise<void>
  await act(async () => {
    previous = result.current.focus(saved)
  })
  await act(() => result.current.focus(local))
  await act(async () => {
    resolve(listed)
    await previous
  })
  expect(select).toHaveBeenCalledExactlyOnceWith(local.id)
  expect(onNavigate).not.toHaveBeenCalled()
})
it("asks before restoring and confirms membership before changing charts", async () => {
  const { result, select, onNavigate } = setup()
  request
    .mockResolvedValueOnce(empty)
    .mockResolvedValueOnce({ status: 204 })
    .mockResolvedValueOnce(listed)
  await act(() => result.current.focus(saved))
  expect(onNavigate).not.toHaveBeenCalled()
  render(result.current.feedback)
  await act(async () => {
    fireEvent.click(
      screen.getByRole("button", { name: "Add back to Watchlist" })
    )
  })
  expect(request.mock.calls[1].slice(0, 2)).toMatchObject([
    "/watchlists/assets",
    {
      method: "PUT",
      body: JSON.stringify({
        workspaceId: 5,
        addAssetIds: [9],
        removeAssetIds: [],
      }),
    },
  ])
  expect(request.mock.calls[2][0]).toMatch(/^\/watchlists\?page=0/)
  expect(onNavigate).toHaveBeenCalledExactlyOnceWith(9)
  expect(select).toHaveBeenCalledExactlyOnceWith(saved.id)
  expect(request).toHaveBeenCalledTimes(3)
})
it("rechecks uncertain writes, supports cancellation and never resumes automatically", async () => {
  const { result, onNavigate } = setup()
  request
    .mockResolvedValueOnce(empty)
    .mockRejectedValueOnce(new Error())
    .mockResolvedValueOnce(listed)
  await act(() => result.current.focus(saved))
  await act(() => result.current.focus(saved, true))
  expect(onNavigate).not.toHaveBeenCalled()
  await act(() => result.current.focus(saved))
  expect(request.mock.calls.map((c) => c[1].method)).toEqual([
    "GET",
    "PUT",
    "GET",
  ])
  expect(onNavigate).toHaveBeenCalledOnce()
  request.mockResolvedValueOnce(empty)
  await act(() => result.current.focus(saved))
  act(() => result.current.cancel())
  expect(onNavigate).toHaveBeenCalledOnce()
})
it("distinguishes create denial, quota, and a changed workspace", async () => {
  profile.mockResolvedValueOnce({
    ...me,
    permissions: me.permissions.slice(0, 2),
  })
  expect(await checkAlertAsset(5, 12, 9, true)).toEqual({ kind: "denied" })
  expect(request).not.toHaveBeenCalled()
  limits.mockResolvedValue({
    watchlist: { workspaces: [{ workspaceId: 5, used: 3 }], limit: 3 },
  })
  request.mockResolvedValueOnce({ status: 400 })
  expect(await checkAlertAsset(5, 12, 9, true)).toMatchObject({ kind: "full" })
  request.mockResolvedValueOnce({ status: 204 }).mockResolvedValueOnce(listed)
  profile
    .mockResolvedValueOnce(me)
    .mockResolvedValueOnce({ ...me, currentWorkspace: { id: 8 } })
  expect(await checkAlertAsset(5, 12, 9, true)).toEqual({ kind: "permission" })
  expect(await checkAlertAsset(5, 13, 9)).toEqual({ kind: "permission" })
})
