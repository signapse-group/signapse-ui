// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"

const { getNotes } = vi.hoisted(() => ({ getNotes: vi.fn() }))
vi.mock("@/app/api/personal-notes/action", () => ({
  createPersonalNote: vi.fn(),
  deletePersonalNote: vi.fn(),
  getPersonalNote: vi.fn(),
  getPersonalNotes: getNotes,
  updatePersonalNote: vi.fn(),
}))
vi.mock("@/components/editor/plate-editor", () => ({ PlateEditor: () => null }))

import { en } from "@/app/lib/i18n/dictionaries/en"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { PermissionProvider } from "@/components/permission-provider"
import { PersonalNotesQuickSheet } from "@/components/personal-notes-quick-sheet"

afterEach(cleanup)

it("opens personal notes with read permission and no workspace context", async () => {
  getNotes.mockResolvedValue({
    content: [],
    number: 0,
    totalElements: 0,
    totalPages: 0,
    empty: true,
    last: true,
  })
  const user = userEvent.setup()
  render(
    <LocalizationProvider locale="en" dictionary={en}>
      <PermissionProvider permissions={["personal-note:read"]}>
        <PersonalNotesQuickSheet />
      </PermissionProvider>
    </LocalizationProvider>
  )

  await user.click(screen.getByRole("button", { name: "Notes" }))
  await waitFor(() => expect(getNotes).toHaveBeenCalledOnce())
  expect(screen.getByRole("dialog")).toBeVisible()
})
