// @vitest-environment jsdom
import {
  cleanup,
  render,
  screen,
  within,
  waitFor,
  fireEvent,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { vi as vietnamese } from "@/app/lib/i18n/dictionaries/vi"
import {
  TemplateLibrary,
  type PersonalTemplate,
} from "@/app/[lang]/(main)/telegram/templates/template-library"

afterEach(cleanup)
const row: PersonalTemplate = {
  key: "1",
  name: "Gold",
  language: { key: "en", label: "English" },
  status: "changed",
  updatedAt: new Date(2026, 11, 30),
  schedules: 2,
}
const library = {
  accountKey: "owner",
  rows: [
    row,
    {
      ...row,
      key: "3",
      name: "Tokyo",
      language: { key: "ja", label: "Japanese" },
    },
    { ...row, key: "2", name: null, language: null, status: "draft" as const },
  ],
  starters: [],
}
const props = { dictionary: en, locale: "en" as const, access: library }
const t = en.telegramTemplates
const clickButton = (user: ReturnType<typeof userEvent.setup>, name: string) =>
  user.click(screen.getByRole("button", { name }))

it("keeps access, loading and retry separate from empty content", async () => {
  const retry = vi.fn()
  const { rerender } = render(<TemplateLibrary {...props} access={null} />)
  expect(screen.getByRole("alert").textContent).toBe(t.denied)
  rerender(<TemplateLibrary dictionary={en} access="loading" />)
  expect(screen.getByRole("status").textContent).toBe(t.loading)
  rerender(<TemplateLibrary {...props} access={{ retry }} />)
  await clickButton(userEvent.setup(), t.retry)
  expect(retry).toHaveBeenCalledOnce()
  expect(screen.queryByText("Gold")).toBeNull()
})

it("combines name, status and language filters and resets on account change", async () => {
  const user = userEvent.setup()
  const { rerender } = render(<TemplateLibrary {...props} />)
  expect(screen.getByText(t.untitled)).toBeTruthy()
  expect(screen.getByText(t.unset)).toBeTruthy()
  expect(screen.queryByRole("button")).toBeNull()
  await user.type(screen.getByRole("searchbox"), " GoLD ")
  await waitFor(() => expect(screen.queryByText(t.untitled)).toBeNull())
  for (const [name, option] of [
    [t.status, t.changed],
    [t.language, "Japanese"],
  ]) {
    await user.click(screen.getByRole("combobox", { name }))
    await user.click(await screen.findByRole("option", { name: option }))
  }
  expect(screen.getByText(t.noResults)).toBeTruthy()
  await clickButton(user, t.clear)
  expect(screen.getByText("Gold")).toBeTruthy()
  await user.click(screen.getByRole("combobox", { name: t.language }))
  await user.click(await screen.findByRole("option", { name: "Japanese" }))
  expect(screen.getByText("Tokyo")).toBeTruthy()
  expect(screen.queryByText("Gold")).toBeNull()
  await user.click(screen.getByRole("combobox", { name: t.language }))
  await user.click(await screen.findByRole("option", { name: t.unset }))
  expect(screen.getByText(t.untitled)).toBeTruthy()
  expect(screen.queryByText("Tokyo")).toBeNull()
  await user.type(screen.getByRole("searchbox"), "Gold")
  rerender(
    <TemplateLibrary
      {...props}
      access={{ ...library, accountKey: "other", rows: [] }}
    />
  )
  expect(screen.getByText(t.empty)).toBeTruthy()
  expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe("")
  expect(screen.queryByText(t.blank)).toBeNull()
})

it("restores search, language, status and tab from the URL without losing unrelated parameters", async () => {
  const user = userEvent.setup()
  const original = window.location.href
  try {
    window.history.replaceState(
      null,
      "",
      "/en/telegram/templates?status=changed&language=EN&q=Gold&other=1&page=9"
    )
    render(
      <TemplateLibrary
        {...props}
        access={{ ...library, search: window.location.search }}
      />
    )
    expect(screen.getByRole("searchbox")).toHaveValue("Gold")
    expect(screen.getByText("Gold")).toBeVisible()
    expect(screen.queryByText("Tokyo")).toBeNull()
    await user.clear(screen.getByRole("searchbox"))
    await user.type(screen.getByRole("searchbox"), "x &+")
    await waitFor(() =>
      expect(new URLSearchParams(location.search).get("q")).toBe("x &+")
    )
    expect(location.search).toContain("other=1")
    expect(location.search).not.toContain("page=")
    const prior = location.href
    await user.click(screen.getByRole("tab", { name: t.starters }))
    expect(location.search).toContain("tab=starters")
    window.history.replaceState(null, "", prior)
    fireEvent(window, new PopStateEvent("popstate"))
    expect(screen.getByRole("searchbox")).toHaveValue("x &+")
    await clickButton(user, t.clear)
    expect(location.search).toBe("?other=1")
  } finally {
    window.history.replaceState(null, "", original)
  }
})

it.each([
  ["draft", "draft"],
  ["applied", "applied"],
  ["changed", "applied"],
] as const)("defaults to the right source for %s", async (status, source) => {
  const duplicate = vi.fn()
  const user = userEvent.setup()
  render(
    <TemplateLibrary
      {...props}
      access={{ ...library, rows: [{ ...row, status, duplicate }] }}
    />
  )
  const trigger = screen.getByRole("button", { name: "Actions · Gold" })
  trigger.focus()
  await user.keyboard("{Enter}")
  const menu = await screen.findByRole("menu")
  const items = within(menu).getAllByRole("menuitem")
  expect(items.length).toBe(status === "changed" ? 2 : 1)
  await user.click(items[0])
  expect(duplicate).toHaveBeenCalledWith(source)
  if (status === "changed") {
    await user.click(trigger)
    await user.click(await screen.findByRole("menuitem", { name: t.copyDraft }))
    expect(duplicate).toHaveBeenLastCalledWith("draft")
  }
})

it("offers blank creation and previews five starters with independent locale selections", async () => {
  const user = userEvent.setup()
  const createBlank = vi.fn(),
    copy = vi.fn()
  const starters = [
    "Morning Brief",
    "Professional Analysis",
    "Scalping Update",
    "Technical Outlook",
    "Trader Community",
  ].map((name) => ({
    key: name,
    name,
    examples: {
      vi: { title: "Vàng", body: "Bản tin" },
      en: { title: "Gold", body: "Brief" },
    },
    copy,
  }))
  render(
    <TemplateLibrary
      dictionary={vietnamese}
      locale="vi"
      access={{ ...library, rows: [], starters, createBlank }}
    />
  )
  const labels = vietnamese.telegramTemplates
  await clickButton(user, labels.blank)
  expect(createBlank).toHaveBeenCalledOnce()
  await clickButton(user, labels.starters)
  expect(screen.getAllByText("Vàng")).toHaveLength(5)
  await user.click(screen.getAllByRole("combobox")[0])
  await user.click(await screen.findByRole("option", { name: labels.en }))
  expect(screen.getAllByText("Vàng")).toHaveLength(4)
  expect(screen.getByText("Gold")).toBeTruthy()
  await clickButton(user, labels.use + " · Morning Brief")
  await clickButton(user, labels.use + " · Trader Community")
  expect(copy.mock.calls).toEqual([["en"], ["vi"]])
})
