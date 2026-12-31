// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { TelegramDraftSession } from "@/app/[lang]/(main)/telegram/templates/draft-session"
import { en } from "@/app/lib/i18n/dictionaries/en"

const t = en.telegramDraft
const initial = { value: "", revision: 1 }
const base = {
  accountKey: "account-A",
  templateKey: "template",
  canView: true,
  initial,
  sameContent: (a: string, b: string) => a === b,
  dictionary: en,
  latest: async () => ({ value: "latest", revision: 9 }),
  save: vi.fn<
    (
      value: string,
      revision: number
    ) => Promise<{ errorCode: string } | { result: number }>
  >(async () => ({
    result: 2,
  })),
}

function view(
  overrides: Partial<typeof base> & {
    copy?: (v: string) => Promise<void>
    discard?: (
      revision: number
    ) => Promise<{ result: typeof initial } | { errorCode: string }>
  } = {}
) {
  return (
    <TelegramDraftSession {...base} {...overrides}>
      {({ value, onChange, readOnly, isDraftSaved }) => (
        <textarea
          value={value}
          readOnly={readOnly}
          data-saved={isDraftSaved}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </TelegramDraftSession>
  )
}
function edit(value: string) {
  fireEvent.change(screen.getByRole("textbox"), { target: { value } })
}
function warned() {
  return !window.dispatchEvent(new Event("beforeunload", { cancelable: true }))
}
function tick() {
  return act(async () => {
    await vi.advanceTimersByTimeAsync(600)
  })
}
function reconnect() {
  fireEvent(window, new Event("offline"))
  fireEvent(window, new Event("online"))
}
async function confirm(label: string) {
  fireEvent.click(screen.getByRole("button", { name: label }))
  const dialog = screen.getByRole("alertdialog")
  await act(async () => {
    fireEvent.click(within(dialog).getByRole("button", { name: label }))
  })
}

describe("Telegram draft session", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it("serializes saves and never acknowledges changes made in flight", async () => {
    let resolve!: (outcome: { result: number }) => void
    base.save.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done
        })
    )
    render(view())
    expect(warned()).toBe(false)
    edit("first")
    await tick()
    edit("x".repeat(4001))
    await tick()
    expect(base.save).toHaveBeenCalledTimes(1)
    await act(async () => resolve({ result: 3 }))
    expect(warned()).toBe(true)
    expect(screen.getByRole("textbox")).toHaveAttribute("data-saved", "false")
    await tick()
    expect(base.save).toHaveBeenLastCalledWith("x".repeat(4001), 3)
    expect(warned()).toBe(false)
    expect(screen.getByText(t.saved)).toBeVisible()
  })

  it("retries the newest offline edit and preserves content after failure", async () => {
    base.save.mockRejectedValueOnce(new Error())
    const latest = vi.fn(async () => initial)
    render(view({ latest }))
    fireEvent(window, new Event("offline"))
    edit("first")
    edit("second")
    await tick()
    expect(screen.getByText(t.offline)).toBeVisible()
    expect(base.save).not.toHaveBeenCalled()
    fireEvent(window, new Event("online"))
    await tick()
    expect(base.save).toHaveBeenCalledWith("second", 1)
    expect(screen.getByText(t.failed)).toBeVisible()
    expect(warned()).toBe(true)
    fireEvent.click(screen.getByRole("button", { name: t.retry }))
    await tick()
    expect(latest).toHaveBeenCalledOnce()
    expect(base.save).toHaveBeenCalledOnce()
    await tick()
    expect(base.save).toHaveBeenCalledTimes(2)
    expect(warned()).toBe(false)
  })

  it("accepts a lost acknowledgement only after checking the saved content", async () => {
    base.save.mockRejectedValueOnce(new Error())
    const latest = vi.fn(async () => ({ value: "mine", revision: 4 }))
    render(view({ latest }))
    edit("mine")
    await tick()
    reconnect()
    await tick()
    await tick()
    expect(latest).toHaveBeenCalledOnce()
    expect(base.save).toHaveBeenCalledOnce()
    expect(warned()).toBe(false)
    expect(screen.getByText(t.saved)).toBeVisible()
  })

  it("reports saved after a manual check confirms the current draft", async () => {
    base.save.mockRejectedValueOnce(new Error())
    const discard = vi.fn(async () => ({ result: initial }))
    const latest = vi.fn(async () => ({ value: "mine", revision: 4 }))
    render(view({ latest, discard }))
    edit("mine")
    await tick()
    fireEvent.click(screen.getByRole("button", { name: t.check }))
    await tick()
    expect(screen.getByText(t.saved)).toBeVisible()
    expect(screen.queryByText(t.paused)).toBeNull()
    expect(warned()).toBe(false)
    expect(discard).not.toHaveBeenCalled()
    expect(base.save).toHaveBeenCalledOnce()
  })

  it("stops if content changed without a corresponding revision change", async () => {
    base.save.mockRejectedValueOnce(new Error())
    render(view({ latest: async () => ({ value: "different", revision: 1 }) }))
    edit("local")
    await tick()
    reconnect()
    await tick()
    expect(screen.getByText(t.conflict)).toBeVisible()
    expect(screen.getByRole("textbox")).toHaveValue("local")
    expect(base.save).toHaveBeenCalledOnce()
  })

  it("preserves edits made during readback and uses the recovered revision", async () => {
    base.save.mockRejectedValueOnce(new Error())
    let resolve!: (snapshot: typeof initial) => void
    const latest = () =>
      new Promise<typeof initial>((done) => {
        resolve = done
      })
    render(view({ latest }))
    edit("sent")
    await tick()
    edit("second")
    await tick()
    edit("third")
    await act(async () => resolve({ value: "sent", revision: 4 }))
    expect(warned()).toBe(true)
    expect(screen.getByRole("textbox")).toHaveValue("third")
    await tick()
    expect(base.save.mock.calls).toEqual([
      ["sent", 1],
      ["third", 4],
    ])
  })

  it("never retries a write after readback failure or divergent remote data", async () => {
    base.save.mockRejectedValueOnce(new Error())
    const latest = vi.fn(base.latest).mockRejectedValueOnce(new Error())
    render(view({ latest }))
    edit("mine")
    await tick()
    reconnect()
    await tick()
    expect(screen.getByText(t.failed)).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: t.retry }))
    await tick()
    expect(screen.getByText(t.conflict)).toBeVisible()
    expect(screen.getByRole("textbox")).toHaveValue("mine")
    expect(warned()).toBe(true)
    expect(base.save).toHaveBeenCalledOnce()
    expect(latest).toHaveBeenCalledTimes(2)
  })

  it("does not infer a revision conflict from a generic 409", async () => {
    base.save.mockResolvedValueOnce({ errorCode: "409" })
    render(view())
    edit("mine")
    await tick()
    expect(screen.getByText(t.failed)).toBeVisible()
    expect(screen.queryByText(t.latest)).toBeNull()
    expect(warned()).toBe(true)
  })

  it("does not auto-save or replay an unacknowledged discard", async () => {
    const discard = vi.fn(async () => {
      throw new Error()
    })
    const latest = vi.fn(base.latest)
    render(view({ discard, latest }))
    edit("local")
    await confirm(t.discard)
    reconnect()
    await tick()
    expect(screen.getByText(t.discardFailed)).toBeVisible()
    expect(screen.queryByText(t.discard)).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: t.check }))
    await tick()
    expect(latest).toHaveBeenCalledOnce()
    expect(discard).toHaveBeenCalledOnce()
    expect(screen.getByText(t.conflict)).toBeVisible()
    expect(screen.getByRole("textbox")).toHaveValue("local")
    expect(base.save).not.toHaveBeenCalled()
  })

  it("halts on conflict through reconnect and loads the latest only after confirmation", async () => {
    base.save.mockResolvedValueOnce({ errorCode: "TEMPLATE_REVISION_CONFLICT" })
    render(view())
    edit("mine")
    await tick()
    expect(screen.getByText(t.conflict)).toBeVisible()
    expect(screen.queryByText(t.copy)).toBeNull()
    reconnect()
    edit("more")
    await tick()
    expect(base.save).toHaveBeenCalledTimes(1)
    await confirm(t.latest)
    expect(screen.getByRole("textbox")).toHaveValue("latest")
    edit("next")
    await tick()
    expect(base.save).toHaveBeenLastCalledWith("next", 9)
  })

  it("copies current editor content without writing to the conflicting source", async () => {
    const copy = vi.fn(async () => {})
    base.save.mockResolvedValueOnce({ errorCode: "TEMPLATE_REVISION_CONFLICT" })
    render(view({ copy }))
    edit("local")
    await tick()
    edit("updated")
    fireEvent.click(screen.getByRole("button", { name: t.copy }))
    await tick()
    expect(copy).toHaveBeenCalledWith("updated")
    expect(base.save).toHaveBeenCalledTimes(1)
    expect(warned()).toBe(false)
    edit("new change")
    expect(warned()).toBe(true)
  })

  it("restores applied content using the acknowledged draft revision", async () => {
    const discard = vi.fn(async () => ({
      result: { value: "applied", revision: 7 },
    }))
    render(view({ discard }))
    edit("draft")
    await tick()
    await confirm(t.discard)
    expect(discard).toHaveBeenCalledWith(2)
    expect(screen.getByRole("textbox")).toHaveValue("applied")
    expect(base.save).toHaveBeenCalledTimes(1)
  })

  it("keeps the local draft after unsuccessful conflict recovery", async () => {
    base.save.mockResolvedValueOnce({ errorCode: "TEMPLATE_REVISION_CONFLICT" })
    const fail = async () => {
      throw new Error()
    }
    render(view({ latest: fail, copy: fail }))
    edit("mine")
    await tick()
    fireEvent.click(screen.getByRole("button", { name: t.copy }))
    await tick()
    expect(screen.getByText(t.copyFailed)).toBeVisible()
    await confirm(t.latest)
    expect(screen.getByText(t.latestFailed)).toBeVisible()
    expect(screen.getByRole("textbox")).toHaveValue("mine")
    expect(warned()).toBe(true)
    expect(base.save).toHaveBeenCalledTimes(1)
  })

  it("drops pending edits on account switch and denies missing permissions", async () => {
    const { rerender } = render(view())
    edit("private")
    rerender(view({ accountKey: "account-B", save: undefined }))
    await tick()
    expect(screen.getByRole("textbox")).toHaveValue("")
    expect(screen.getByRole("textbox")).toHaveAttribute("readonly")
    expect(base.save).not.toHaveBeenCalled()
    rerender(view({ canView: false }))
    expect(screen.queryByRole("textbox")).toBeNull()
  })
})
