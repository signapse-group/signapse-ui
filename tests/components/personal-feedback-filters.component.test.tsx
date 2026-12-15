// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"

import { FeedbackListPage } from "@/app/[lang]/(main)/feedback/feedback-list"
import { vi as dictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"

const navigation = vi.hoisted(() => ({
  params: new URLSearchParams(),
  replace: vi.fn(),
}))

vi.mock("next/navigation", () => ({
  usePathname: () => "/vi/feedback",
  useRouter: () => ({ replace: navigation.replace }),
  useSearchParams: () => navigation.params,
}))
vi.mock("@/components/feedback/feedback-compose-dialog", () => ({
  FeedbackComposeDialog: () => null,
}))

afterEach(() => {
  cleanup()
  navigation.replace.mockClear()
})

function showHistory(query: string) {
  navigation.params = new URLSearchParams(query)
  render(
    <LocalizationProvider locale="vi" dictionary={dictionary}>
      <FeedbackListPage
        initialPage={{
          content: [],
          totalElements: 0,
          totalPages: 0,
          number: 0,
          size: 20,
          numberOfElements: 0,
        }}
      />
    </LocalizationProvider>
  )
}

it("combines the keyword and status, retains size and returns to page one", async () => {
  showHistory("page=3&size=20&status=REVIEWED")
  const input = screen.getByRole("searchbox", {
    name: dictionary.feedback.queueSearchLabel,
  })
  fireEvent.change(input, { target: { value: "  A & B " } })
  await waitFor(() =>
    expect(navigation.replace).toHaveBeenLastCalledWith(
      "/vi/feedback?page=1&size=20&status=REVIEWED&q=A+%26+B"
    )
  )
})

it("restores the keyword, changes status and resets both filters on an empty result", async () => {
  const user = userEvent.setup()
  showHistory("q=chart&size=20")
  expect(screen.getByRole("searchbox")).toHaveValue("chart")
  expect(
    screen.getByText(dictionary.feedback.queueNoResultsTitle)
  ).toBeVisible()
  await user.click(
    screen.getByRole("combobox", { name: dictionary.feedback.queueStatusLabel })
  )
  await user.click(
    await screen.findByRole("option", {
      name: dictionary.feedback.statuses.REVIEWED,
    })
  )
  expect(navigation.replace).toHaveBeenLastCalledWith(
    "/vi/feedback?q=chart&size=20&status=REVIEWED&page=1"
  )
  await user.click(
    screen.getByRole("button", { name: dictionary.common.reset })
  )
  expect(navigation.replace).toHaveBeenLastCalledWith(
    "/vi/feedback?size=20&page=1"
  )
  expect(screen.getByRole("searchbox")).toHaveValue("")
})
