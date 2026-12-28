// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import {
  act,
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from "@testing-library/react"
import { AlertSession } from "@/app/[lang]/(main)/market-charts/alerts/session"
import type { ChartAlertSlot } from "@/app/[lang]/(main)/market-charts/market-chart-workbench"
import {
  conditionName,
  levelRule,
  singleRule,
  leaves,
} from "@/app/[lang]/(main)/market-charts/alerts/conditions"
import type { SavedAlert } from "@/app/[lang]/(main)/market-charts/alerts/contract"
import {
  editDraft,
  updateRequest,
  expireRows,
} from "@/app/[lang]/(main)/market-charts/alerts/lifecycle"
import {
  expiryAt,
  expiryRequest,
} from "@/app/[lang]/(main)/market-charts/alerts/expiry"
const { read, save, transition, renew } = vi.hoisted(() => ({
  read: vi.fn(),
  save: vi.fn(),
  transition: vi.fn(),
  renew: vi.fn(),
}))
vi.mock("@/app/[lang]/(main)/market-charts/alerts/action", () => ({
  loadAlerts: read,
  updateAlert: save,
  transitionAlert: transition,
  renewAlert: renew,
}))
vi.mock("@/app/lib/i18n/provider", () => ({
  useLocalization: () => ({ locale: "en" }),
}))
const seed: SavedAlert = {
  id: "71",
  name: "Original",
  asset: "BTC",
  assetId: 5,
  source: "Spot",
  rule: levelRule("97000", "touch"),
  version: 1,
  status: "active",
  frequency: "once",
  cooldown: "5m",
  telegram: false,
}
let row: SavedAlert | undefined
let slot: ChartAlertSlot
const btn = (name: string) => screen.getByRole("button", { name })
const click = (name: string) => fireEvent.click(btn(name))
function snapshot() {
  return {
    kind: "ready" as const,
    rows: row ? [row] : [],
    usage: {
      active: row?.status === "active" ? 1 : 0,
      limit: 5,
      workspace: "US",
    },
  }
}
async function start(name = "Original") {
  render(
    <AlertSession
      workspaceId={7}
      assetId={5}
      symbol="BTC"
      chartReady
      render={(value) => {
        slot = value
        return (
          <>
            {value.toggle}
            {value.panel}
            {value.overlay}
          </>
        )
      }}
    />
  )
  click("Alerts")
  await screen.findByRole("button", { name })
}
beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }))
  row = seed
  read.mockImplementation(async () => snapshot())
})
afterEach(() => {
  vi.unstubAllGlobals()
  cleanup()
  vi.resetAllMocks()
})
it("keeps an edit across a stale duplicate confirmation, reloads only on demand and writes the new revision", async () => {
  await start()
  click("Edit Original")
  const name = screen.getByLabelText("Alert name")
  fireEvent.change(name, { target: { value: "Draft" } })
  row = {
    ...seed,
    name: "Remote",
    rule: levelRule("99000", "touch"),
    version: 2,
  }
  save
    .mockResolvedValueOnce({ kind: "duplicate", row: { ...seed, id: "72" } })
    .mockResolvedValueOnce({ kind: "STALE_REVISION" })
  click("Save changes")
  fireEvent.click(await screen.findByRole("button", { name: "Save anyway" }))
  expect(
    await screen.findByText("This alert was updated elsewhere.")
  ).toBeVisible()
  expect(name).toHaveValue("Draft")
  expect(screen.getByLabelText(/Target price/)).toHaveValue("97000")
  expect(btn("Save changes")).toBeDisabled()
  expect(save.mock.calls[1]).toMatchObject([
    7,
    71,
    1,
    { name: "Draft", confirmDuplicate: true },
    undefined,
  ])
  expect(read.mock.calls.every((call) => call[1] === undefined)).toBe(true)
  row = { ...row, rule: levelRule("99500", "touch"), version: 3 }
  click("Reload latest")
  await waitFor(() => expect(name).toHaveValue("Remote"))
  expect(screen.getByLabelText(/Target price/)).toHaveValue("99500")
  save.mockResolvedValueOnce({ kind: "saved", row })
  click("Save changes")
  await screen.findByRole("button", { name: "Remote" })
  expect(save.mock.calls[2].slice(0, 3)).toEqual([7, 71, 3])
})
it("only shows the completed notice for a trigger during edit, keeps completed on quota error, dismisses and confirms deletion", async () => {
  await start()
  click("Edit Original")
  row = { ...seed, status: "completed", version: 2 }
  save.mockResolvedValue({ kind: "saved", row })
  click("Save changes")
  expect(
    await screen.findByText(/triggered while you were editing/)
  ).toBeVisible()
  transition.mockResolvedValueOnce({ kind: "QUOTA_EXCEEDED" })
  click("Reactivate")
  expect(await screen.findByRole("dialog")).toBeVisible()
  click("Cancel")
  click("Dismiss")
  expect(btn("Reactivate Original")).toBeEnabled()
  click("Edit Original")
  click("Save changes")
  await screen.findByRole("button", { name: "Edit Original" })
  expect(screen.queryByText(/triggered while you were editing/)).toBeNull()
  click("Edit Original")
  click("Delete alert")
  expect(transition).toHaveBeenCalledTimes(1)
  transition.mockImplementationOnce(async () => {
    row = undefined
    return { kind: "deleted" }
  })
  fireEvent.click(
    within(screen.getByRole("alertdialog")).getByRole("button", {
      name: "Delete",
    })
  )
  expect(await screen.findByText("No alerts yet")).toBeVisible()
  expect(transition.mock.calls[1].slice(0, 4)).toEqual([7, 71, 2, "delete"])
})
it("hides only chart overlays without changing the saved alerts", async () => {
  await start()
  click("Hide alert lines")
  expect(slot.live!.rows).toEqual([])
  expect(btn("Original")).toBeVisible()
  click("Show alert lines")
  expect(slot.live!.rows[0].id).toBe(seed.id)
  expect(save).not.toHaveBeenCalled()
  expect(transition).not.toHaveBeenCalled()
})

it("updates generated names on drop and restores the saved level after a rejection", async () => {
  const name = conditionName(seed.rule, seed.asset, "vi")
  row = { ...seed, name }
  await start(name)
  click(name)
  const next = levelRule("98000", "touch")
  save.mockResolvedValueOnce({
    kind: "INVALID_FIELD",
    field: "condition.price",
  })
  await act(async () => {
    slot.live!.commit!(row!, next)
  })
  expect(save.mock.calls[0][3].name).toBe(conditionName(next, seed.asset, "vi"))
  expect(screen.getByRole("alert")).toBeVisible()
  expect(leaves(slot.live!.rows[0].rule)[0].price).toBe("97000")
})

it("keeps a dropped price for review on revision conflict", async () => {
  await start()
  click("Original")
  save.mockResolvedValueOnce({ kind: "STALE_REVISION" })
  await act(async () => {
    slot.live!.commit!(seed, levelRule("98000", "touch"))
  })
  expect(
    await screen.findByText("This alert was updated elsewhere.")
  ).toBeVisible()
  expect(screen.getByLabelText(/Target price/)).toHaveValue("98000")
  expect(btn("Save changes")).toBeDisabled()
})

it("saves a dropped zone once and ignores pre-pause polling", async () => {
  row = {
    ...seed,
    rule: singleRule({ operator: "inside", lower: "7", upper: "10" }),
  }
  await start()
  click("Original")
  const zone = row
  const rule = singleRule({ operator: "inside", lower: "8", upper: "11" })
  save.mockImplementationOnce(async () => {
    row = { ...zone, rule, version: 2 }
    return { kind: "saved", row }
  })
  await act(async () => {
    slot.live!.commit!(zone, rule)
  })
  expect(save).toHaveBeenCalledTimes(1)
  expect(save).toHaveBeenCalledWith(
    7,
    71,
    1,
    updateRequest(editDraft({ ...zone, rule }), false),
    undefined
  )
  expect(leaves(slot.live!.rows[0].rule)[0].lower).toBe("8")
  expect(slot.live!.rows[0].version).toBe(2)
  expect(screen.queryByLabelText(/Lower bound/)).toBeNull()
  let resolve!: (s: ReturnType<typeof snapshot>) => void
  const old = snapshot()
  read.mockImplementationOnce(
    () =>
      new Promise((r) => {
        resolve = r
      })
  )
  await act(async () => {
    fireEvent(window, new Event("online"))
  })
  expect(resolve).toBeTypeOf("function")
  transition.mockImplementationOnce(async () => {
    row = { ...zone, status: "paused" }
    return { kind: "saved", row }
  })
  click("Pause Original")
  await screen.findByRole("button", { name: "Resume Original" })
  await act(async () => resolve(old))
  expect(btn("Resume Original")).toBeVisible()
  expect(screen.getByText("0 / 5")).toBeVisible()
})
it("renews an expired alert as paused without triggering resume", async () => {
  row = { ...seed, status: "expired", expiresAt: "2021-12-24T09:00:00Z" }
  await start()
  click("Renew")
  renew.mockImplementationOnce(async () => {
    row = { ...seed, status: "paused", version: 2 }
    return { kind: "saved", row }
  })
  click("Renew as paused")
  expect(
    await screen.findByRole("button", { name: "Resume Original" })
  ).toBeVisible()
  expect(renew).toHaveBeenCalledWith(
    7,
    71,
    1,
    expect.objectContaining({ expiration: "CUSTOM" }),
    undefined
  )
  expect(transition).not.toHaveBeenCalled()
})
it("preserves absolute expiration on unrelated edits, delegates presets and drops live readings at expiry", () => {
  const expiresAt = "2030-01-03T10:00:03.501Z"
  const active = { ...seed, expiresAt }
  const payload = updateRequest(editDraft(active), false)
  expect(payload).not.toHaveProperty("expiration")
  expect(payload).not.toHaveProperty("expiresAt")
  expect(expiryRequest({ preset: "hour", local: "" })).toEqual({
    expiration: "ONE_HOUR",
  })
  expect(
    expiryAt({ preset: "custom", local: "2000-01-01T00:00" }, Date.now())
  ).toBeNull()
  const saved = {
    ...snapshot(),
    rows: [
      active,
      { ...active, id: "2", status: "paused" as const },
      { ...active, id: "3", status: "completed" as const },
    ],
  }
  expect(expireRows(saved, Date.parse(expiresAt) - 1).usage.active).toBe(1)
  const expired = expireRows(saved, Date.parse(expiresAt))
  expect(expired.usage.active).toBe(0)
  expect(expired.rows.every((r) => r.status === "expired" && !r.movement)).toBe(
    true
  )
})

async function requestDeletion() {
  await act(async () => slot.live!.focus(row!))
  act(() => slot.live!.remove!(row!))
  return screen.getByRole("alertdialog", { name: "Delete this alert?" })
}
it("cancels by button or Escape and pins the entire chart alert through a remote update", async () => {
  row = {
    ...seed,
    rule: {
      ...seed.rule,
      children: [
        ...seed.rule.children,
        ...singleRule({
          id: "zone",
          operator: "inside",
          lower: "10",
          upper: "20",
        }).children,
      ],
    },
  }
  await start()
  const dialog = await requestDeletion()
  expect(dialog).toHaveAttribute("data-size", "sm")
  expect(dialog).toHaveAccessibleDescription(/can’t undo/)
  expect(within(dialog).getByText("Original")).toBeVisible()
  expect(within(dialog).getByText("BTC")).toBeVisible()
  expect(within(dialog).getByText(/entire alert/)).toBeVisible()
  fireEvent.keyDown(dialog, { key: "Escape" })
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
  await requestDeletion()
  click("Cancel")
  const confirmation = await requestDeletion()
  fireEvent.keyDown(confirmation, { key: "Enter", repeat: true })
  expect(transition).not.toHaveBeenCalled()
  row = { ...seed, version: 2, name: "Remote" }
  await act(async () => {
    fireEvent(window, new Event("online"))
  })
  transition.mockResolvedValueOnce({ kind: "STALE_REVISION" })
  fireEvent.keyDown(confirmation, { key: "Enter" })
  expect(
    await screen.findByText("This alert was updated elsewhere.")
  ).toBeVisible()
  expect(btn("Delete alert")).toBeDisabled()
  expect(transition.mock.calls).toEqual([
    [7, 71, 1, "delete", false, undefined],
  ])
  click("Reload latest")
  await waitFor(() =>
    expect(screen.getByLabelText("Alert name")).toHaveValue("Remote")
  )
  expect(btn("Delete alert")).toBeEnabled()
  expect(transition).toHaveBeenCalledTimes(1)
})
it("requires review after dismissing a stale delete even when polling already picked up the new version", async () => {
  await start()
  const dialog = await requestDeletion()
  row = { ...seed, version: 2, name: "Remote" }
  await act(async () => {
    fireEvent(window, new Event("online"))
  })
  transition.mockResolvedValueOnce({ kind: "STALE_REVISION" })
  fireEvent.keyDown(dialog, { key: "Enter" })
  await screen.findByText("This alert was updated elsewhere.")
  fireEvent.keyDown(document, { key: "Escape" })
  await screen.findByRole("button", { name: "Remote" })
  act(() => slot.live!.remove!(row!))
  expect(screen.queryByRole("alertdialog")).toBeNull()
  expect(screen.getByLabelText("Alert name")).toHaveValue("Remote")
  expect(transition).toHaveBeenCalledTimes(1)
  click("Delete alert")
  expect(screen.getByRole("alertdialog")).toHaveAccessibleDescription(/Remote/)
  expect(transition).toHaveBeenCalledTimes(1)
})
it("retains the chart on network failure and reports permission loss", async () => {
  await start()
  vi.stubGlobal("matchMedia", () => ({ matches: true }))
  const dialog = await requestDeletion()
  expect(slot.panel).toBeFalsy()
  transition.mockRejectedValueOnce(new Error("offline"))
  fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }))
  expect(await within(dialog).findByRole("alert")).toHaveTextContent(
    /confirm deletion/
  )
  expect(slot.live!.rows[0].id).toBe("71")
  transition.mockResolvedValueOnce({ kind: "permission" })
  fireEvent.keyDown(dialog, { key: "Enter" })
  expect(await screen.findByText(/You need permission/)).toBeVisible()
  expect(screen.queryByRole("alertdialog")).toBeNull()
  expect(transition).toHaveBeenCalledTimes(2)
})
it("removes only the confirmed row and its chart marks once", async () => {
  const other = { ...seed, id: "72", name: "Other" }
  read.mockImplementation(async () => ({
    ...snapshot(),
    rows: [...snapshot().rows, other],
  }))
  await start()
  const dialog = await requestDeletion()
  transition.mockImplementationOnce(async () => {
    row = undefined
    return { kind: "deleted" }
  })
  fireEvent.keyDown(dialog, { key: "Enter" })
  expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled()
  expect(within(dialog).getByRole("button", { name: /Delete/ })).toBeDisabled()
  expect(within(dialog).getByRole("status")).toBeVisible()
  fireEvent.keyDown(dialog, { key: "Enter" })
  await waitFor(() => expect(slot.live!.rows.map((r) => r.id)).toEqual(["72"]))
  expect(slot.live!.selected).toBeNull()
  expect(btn("Other")).toBeVisible()
  expect(screen.queryByText("Original")).toBeNull()
  expect(transition).toHaveBeenCalledTimes(1)
})
