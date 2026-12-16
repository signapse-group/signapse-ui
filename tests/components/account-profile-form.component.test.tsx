// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent, { type UserEvent } from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

type PasswordCredentials = {
  currentPassword: string
  newPassword: string
}

type PasswordUpdateResult = "updated" | "not-authorized"

type PasswordFetcher = (
  credentials: PasswordCredentials
) => Promise<PasswordUpdateResult>

const session = vi.hoisted(() => ({
  user: { id: "test-user" },
  startVerification: vi.fn(),
  attemptFirstFactorVerification: vi.fn(),
}))

const {
  routerRefresh,
  toastError,
  toastSuccess,
  getMeMock,
  clerkUpdatePassword,
  useReverificationMock,
} = vi.hoisted(() => ({
  routerRefresh: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  getMeMock: vi.fn(),
  clerkUpdatePassword: vi.fn(),
  useReverificationMock: vi.fn(),
}))

vi.mock("@/app/api/user/action", () => ({
  getMe: getMeMock,
  updateMyProfile: vi.fn(),
}))

vi.mock("@clerk/nextjs", () => ({
  useReverification: (fetcher: PasswordFetcher) =>
    useReverificationMock(fetcher),
  useSession: () => ({ session }),
  useUser: () => ({
    isLoaded: true,
    isSignedIn: true,
    user: { id: "test-user", updatePassword: clerkUpdatePassword },
  }),
}))

vi.mock("@clerk/nextjs/errors", () => ({
  isClerkAPIResponseError: (error: unknown) =>
    !!error && typeof error === "object" && "errors" in error,
  isReverificationCancelledError: (error: unknown) =>
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "reverification_cancelled",
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: routerRefresh }),
}))

vi.mock("sonner", () => ({
  toast: {
    error: toastError,
    success: toastSuccess,
  },
}))

import { getMe, updateMyProfile } from "@/app/api/user/action"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import {
  AccountProfileForm,
  type AccountProfileInitialData,
} from "@/app/[lang]/(main)/account/account-profile-form"

const initialData: AccountProfileInitialData = {
  avatarUrl: "https://example.com/avatar.png",
  avatarFallback: "AM",
  firstName: "Ada",
  lastName: "Miller",
  dateOfBirth: "1990-01-02",
  email: "ada@example.com",
  phoneNumber: "2025550199",
}

function renderProfile(
  overrides: Partial<AccountProfileInitialData> = {},
  locale: "en" | "vi" = "en"
) {
  const dictionary = locale === "vi" ? viDictionary : en

  return render(
    <LocalizationProvider locale={locale} dictionary={dictionary}>
      <AccountProfileForm initialData={{ ...initialData, ...overrides }} />
    </LocalizationProvider>
  )
}

async function selectBirthday(value: string, user: UserEvent) {
  const [year, month, day] = value.split("-").map(Number)
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, day)
  date.setUTCHours(0, 0, 0, 0)
  const monthName = new Intl.DateTimeFormat("en-US", {
    month: "long",
    timeZone: "UTC",
  }).format(date)

  await user.click(screen.getByRole("button", { name: /Date of birth/ }))

  const calendar = screen
    .getByRole("grid")
    .closest<HTMLElement>('[data-slot="calendar"]')!
  await user.selectOptions(
    within(calendar).getByRole("combobox", { name: "Choose the Year" }),
    String(year)
  )
  await user.selectOptions(
    within(calendar).getByRole("combobox", { name: "Choose the Month" }),
    String(month - 1)
  )
  await user.click(
    within(screen.getByRole("grid")).getByRole("button", {
      name: new RegExp(`${monthName} ${day}(?:st|nd|rd|th)?, ${year}`),
    })
  )
  await waitFor(() =>
    expect(screen.queryByRole("grid")).not.toBeInTheDocument()
  )
}

describe("AccountProfileForm", () => {
  afterEach(() => {
    cleanup()
  })

  beforeEach(() => {
    vi.mocked(getMe).mockReset()
    vi.mocked(getMe).mockResolvedValue({ id: 1 } as never)
    vi.mocked(updateMyProfile).mockReset()
    clerkUpdatePassword.mockReset()
    clerkUpdatePassword.mockResolvedValue(undefined)
    useReverificationMock.mockReset()
    useReverificationMock.mockImplementation(
      (fetcher: PasswordFetcher) => async (credentials: PasswordCredentials) =>
        fetcher(credentials)
    )
    routerRefresh.mockReset()
    toastError.mockReset()
    toastSuccess.mockReset()
  })

  it("opens the password dialog with the keyboard and keeps profile edits when canceled", async () => {
    const user = userEvent.setup()
    renderProfile()

    const firstName = screen.getByRole("textbox", { name: /First name/ })
    await user.clear(firstName)
    await user.type(firstName, "Ada Draft")

    const trigger = screen.getByRole("button", { name: "Change password" })
    trigger.focus()
    await user.keyboard("{Enter}")

    const dialog = await screen.findByRole("dialog")
    expect(dialog).toBeVisible()
    expect(
      within(dialog).getByRole("heading", { name: "Change password" })
    ).toBeVisible()
    expect(dialog.contains(document.activeElement)).toBe(true)

    const passwordInputs = [
      within(dialog).getByLabelText(/Current password/),
      within(dialog).getByLabelText(/New password/),
      within(dialog).getByLabelText(/Confirm new password/),
    ]
    for (const input of passwordInputs) {
      expect(input).toHaveAttribute("type", "password")
      expect(input).toBeRequired()
      const hint = within(dialog).getByText(input.getAttribute("placeholder")!)
      expect(hint).toHaveAttribute("aria-hidden", "true")
      expect(hint).toHaveClass(
        "group-has-[:placeholder-shown]/password-control:visible",
        "wrap-anywhere"
      )
    }

    const cancel = within(dialog).getByRole("button", {
      name: en.common.cancel,
    })
    cancel.focus()
    await user.keyboard("{Enter}")
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    )

    expect(trigger).toHaveFocus()
    expect(firstName).toHaveValue("Ada Draft")
    expect(getMe).not.toHaveBeenCalled()
    expect(clerkUpdatePassword).not.toHaveBeenCalled()
  })

  it("toggles password visibility independently, keeps validation, and resets on reopen", async () => {
    const user = userEvent.setup()
    renderProfile()
    await user.click(screen.getByRole("button", { name: "Change password" }))
    let dialog = await screen.findByRole("dialog")

    const currentPassword = within(dialog).getByLabelText(/Current password/)
    const newPassword = within(dialog).getByLabelText(/^New password/)
    const confirmation = within(dialog).getByLabelText(/Confirm new password/)
    await user.type(currentPassword, "current-value")
    await user.type(newPassword, "new-value")
    await user.type(confirmation, "mismatched-value")
    await user.click(
      within(dialog).getByRole("button", { name: "Change password" })
    )
    expect(confirmation).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByRole("alert")).toHaveTextContent(
      en.accountProfile.passwordsDoNotMatch
    )

    const showCurrent = within(dialog).getByRole("button", {
      name: en.accountProfile.showCurrentPassword,
    })
    showCurrent.focus()
    await user.keyboard("{Enter}")
    expect(currentPassword).toHaveAttribute("type", "text")
    expect(newPassword).toHaveAttribute("type", "password")
    expect(confirmation).toHaveAttribute("type", "password")
    expect(currentPassword).toHaveValue("current-value")
    expect(newPassword).toHaveValue("new-value")
    expect(confirmation).toHaveValue("mismatched-value")

    await user.click(
      within(dialog).getByRole("button", {
        name: en.accountProfile.showNewPassword,
      })
    )
    expect(currentPassword).toHaveAttribute("type", "text")
    expect(newPassword).toHaveAttribute("type", "text")
    expect(confirmation).toHaveAttribute("type", "password")
    expect(newPassword).toHaveValue("new-value")
    expect(confirmation).toHaveValue("mismatched-value")
    expect(confirmation).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByRole("alert")).toHaveTextContent(
      en.accountProfile.passwordsDoNotMatch
    )
    expect(getMe).not.toHaveBeenCalled()
    expect(clerkUpdatePassword).not.toHaveBeenCalled()

    await user.click(
      within(dialog).getByRole("button", {
        name: en.accountProfile.hideCurrentPassword,
      })
    )
    expect(currentPassword).toHaveAttribute("type", "password")
    expect(newPassword).toHaveAttribute("type", "text")

    await user.click(
      within(dialog).getByRole("button", {
        name: en.accountProfile.closePasswordDialog,
      })
    )
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    )
    await user.click(screen.getByRole("button", { name: "Change password" }))
    dialog = await screen.findByRole("dialog")
    for (const input of [
      within(dialog).getByLabelText(/Current password/),
      within(dialog).getByLabelText(/^New password/),
      within(dialog).getByLabelText(/Confirm new password/),
    ]) {
      expect(input).toHaveAttribute("type", "password")
    }
  })

  it("localizes each password visibility action in Vietnamese", async () => {
    const user = userEvent.setup()
    renderProfile({}, "vi")
    await user.click(screen.getByRole("button", { name: "Đổi mật khẩu" }))
    const dialog = await screen.findByRole("dialog")

    const showCurrent = within(dialog).getByRole("button", {
      name: viDictionary.accountProfile.showCurrentPassword,
    })
    expect(
      within(dialog).getByRole("button", {
        name: viDictionary.accountProfile.showNewPassword,
      })
    ).toBeVisible()
    expect(
      within(dialog).getByRole("button", {
        name: viDictionary.accountProfile.showConfirmPassword,
      })
    ).toBeVisible()

    await user.click(showCurrent)
    expect(
      within(dialog).getByRole("button", {
        name: viDictionary.accountProfile.hideCurrentPassword,
      })
    ).toBeVisible()
    expect(within(dialog).getByLabelText(/Mật khẩu hiện tại/)).toHaveAttribute(
      "type",
      "text"
    )
  })

  it("requires all fields and announces associated field errors", async () => {
    const user = userEvent.setup()
    renderProfile()
    await user.click(screen.getByRole("button", { name: "Change password" }))
    const dialog = await screen.findByRole("dialog")

    const currentPassword = within(dialog).getByLabelText(/Current password/)
    const newPassword = within(dialog).getByLabelText(/New password/)
    const confirmation = within(dialog).getByLabelText(/Confirm new password/)
    await user.click(
      within(dialog).getByRole("button", { name: "Change password" })
    )

    expect(currentPassword).toHaveAttribute("aria-invalid", "true")
    expect(newPassword).toHaveAttribute("aria-invalid", "true")
    expect(confirmation).toHaveAttribute("aria-invalid", "true")
    expect(currentPassword).toHaveAttribute(
      "aria-describedby",
      "account-current-password-error"
    )
    expect(newPassword).toHaveAttribute(
      "aria-describedby",
      "account-new-password-error"
    )
    expect(confirmation).toHaveAttribute(
      "aria-describedby",
      "account-confirm-password-error"
    )
    expect(screen.getAllByRole("alert")).toHaveLength(3)
    expect(currentPassword).toHaveFocus()
    expect(getMe).not.toHaveBeenCalled()
    expect(clerkUpdatePassword).not.toHaveBeenCalled()
  })

  it("requires an exact confirmation match before permission or Clerk calls", async () => {
    const user = userEvent.setup()
    renderProfile()
    await user.click(screen.getByRole("button", { name: "Change password" }))
    const dialog = await screen.findByRole("dialog")
    const currentPassword = within(dialog).getByLabelText(/Current password/)
    const newPassword = within(dialog).getByLabelText(/New password/)
    const confirmation = within(dialog).getByLabelText(/Confirm new password/)
    const submit = within(dialog).getByRole("button", {
      name: "Change password",
    })

    await user.type(currentPassword, "old-password")
    await user.type(newPassword, " new-password ")
    await user.click(submit)

    expect(confirmation).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Please confirm your new password."
    )
    expect(confirmation).toHaveFocus()
    expect(getMe).not.toHaveBeenCalled()

    await user.type(confirmation, "new-password")
    await user.click(submit)
    expect(confirmation).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByRole("alert")).toHaveTextContent(
      "The passwords do not match."
    )
    expect(getMe).not.toHaveBeenCalled()
    expect(clerkUpdatePassword).not.toHaveBeenCalled()

    await user.clear(confirmation)
    await user.type(confirmation, " new-password ")
    await user.click(submit)

    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith(
        "Password changed successfully."
      )
    )
    expect(getMe).toHaveBeenCalledTimes(1)
    expect(clerkUpdatePassword).toHaveBeenCalledWith({
      currentPassword: "old-password",
      newPassword: " new-password ",
      signOutOfOtherSessions: true,
    })
    expect(clerkUpdatePassword.mock.calls[0][0]).not.toHaveProperty(
      "confirmPassword"
    )
    expect(routerRefresh).not.toHaveBeenCalled()
  })

  it("rejects a new password that exactly matches the current password", async () => {
    const user = userEvent.setup()
    renderProfile()
    await user.click(screen.getByRole("button", { name: "Change password" }))
    const dialog = await screen.findByRole("dialog")

    await user.type(
      within(dialog).getByLabelText(/Current password/),
      "same-password"
    )
    await user.type(
      within(dialog).getByLabelText(/New password/),
      "same-password"
    )
    await user.type(
      within(dialog).getByLabelText(/Confirm new password/),
      "same-password"
    )
    await user.click(
      within(dialog).getByRole("button", { name: "Change password" })
    )

    expect(within(dialog).getByLabelText(/New password/)).toHaveAttribute(
      "aria-invalid",
      "true"
    )
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Choose a password different from your current one."
    )
    expect(getMe).not.toHaveBeenCalled()
    expect(clerkUpdatePassword).not.toHaveBeenCalled()
  })

  it("fails closed when GET /me returns no active profile or cannot be checked", async () => {
    const user = userEvent.setup()
    renderProfile()
    const firstName = screen.getByRole("textbox", { name: /First name/ })
    await user.clear(firstName)
    await user.type(firstName, "Profile draft")
    await user.click(screen.getByRole("button", { name: "Change password" }))
    const dialog = await screen.findByRole("dialog")

    await user.type(
      within(dialog).getByLabelText(/Current password/),
      "current"
    )
    await user.type(within(dialog).getByLabelText(/New password/), "new")
    await user.type(
      within(dialog).getByLabelText(/Confirm new password/),
      "new"
    )

    vi.mocked(getMe).mockResolvedValueOnce(null as never)
    await user.click(
      within(dialog).getByRole("button", { name: "Change password" })
    )

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "We could not verify that your account is active. Sign in again or contact support."
    )
    expect(clerkUpdatePassword).not.toHaveBeenCalled()
    expect(firstName).toHaveValue("Profile draft")

    vi.mocked(getMe).mockRejectedValueOnce(
      new Error("private backend response")
    )
    await user.click(
      within(dialog).getByRole("button", { name: "Change password" })
    )
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "We could not verify that your account is active. Sign in again or contact support."
    )
    expect(
      screen.queryByText("private backend response")
    ).not.toBeInTheDocument()
    expect(clerkUpdatePassword).not.toHaveBeenCalled()
  })

  it("runs the permission check again when Clerk retries after reverification", async () => {
    const user = userEvent.setup()
    const reverificationRequired = { code: "reverification_required" }
    useReverificationMock.mockImplementation(
      (fetcher: PasswordFetcher) =>
        async (credentials: PasswordCredentials) => {
          try {
            return await fetcher(credentials)
          } catch (error) {
            if (error === reverificationRequired) {
              return fetcher(credentials)
            }
            throw error
          }
        }
    )
    vi.mocked(getMe)
      .mockResolvedValueOnce({ id: 1 } as never)
      .mockResolvedValueOnce(null as never)
    clerkUpdatePassword.mockRejectedValueOnce(reverificationRequired)
    renderProfile()
    await user.click(screen.getByRole("button", { name: "Change password" }))
    const dialog = await screen.findByRole("dialog")
    await user.type(
      within(dialog).getByLabelText(/Current password/),
      "current"
    )
    await user.type(within(dialog).getByLabelText(/New password/), "new")
    await user.type(
      within(dialog).getByLabelText(/Confirm new password/),
      "new"
    )
    await user.click(
      within(dialog).getByRole("button", { name: "Change password" })
    )

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "We could not verify that your account is active. Sign in again or contact support."
    )
    expect(getMe).toHaveBeenCalledTimes(2)
    expect(clerkUpdatePassword).toHaveBeenCalledTimes(1)
    expect(toastSuccess).not.toHaveBeenCalled()
  })

  it("reports success only after Clerk completes the retried password change", async () => {
    const user = userEvent.setup()
    const reverificationRequired = {
      errors: [{ code: "session_reverification_required" }],
    }
    session.startVerification.mockResolvedValueOnce({
      status: "needs_first_factor",
      supportedFirstFactors: [{ strategy: "password" }],
    })
    session.attemptFirstFactorVerification.mockResolvedValueOnce({
      status: "complete",
    })
    vi.mocked(getMe)
      .mockResolvedValueOnce({ id: 1 } as never)
      .mockResolvedValueOnce({ id: 1 } as never)
    clerkUpdatePassword
      .mockRejectedValueOnce(reverificationRequired)
      .mockResolvedValueOnce(undefined)
    renderProfile()
    await user.click(screen.getByRole("button", { name: "Change password" }))
    const dialog = await screen.findByRole("dialog")
    await user.type(
      within(dialog).getByLabelText(/Current password/),
      "current"
    )
    await user.type(within(dialog).getByLabelText(/New password/), "new")
    await user.type(
      within(dialog).getByLabelText(/Confirm new password/),
      "new"
    )
    await user.click(
      within(dialog).getByRole("button", { name: "Change password" })
    )

    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith(
        "Password changed successfully."
      )
    )
    expect(session.attemptFirstFactorVerification).toHaveBeenCalledWith({
      strategy: "password",
      password: "current",
    })
    expect(getMe).toHaveBeenCalledTimes(2)
    expect(clerkUpdatePassword).toHaveBeenCalledTimes(2)
    expect(clerkUpdatePassword).toHaveBeenLastCalledWith({
      currentPassword: "current",
      newPassword: "new",
      signOutOfOtherSessions: true,
    })
  })

  it("sends only the two Clerk passwords, keeps this session, and reports success after resolution", async () => {
    const user = userEvent.setup()
    renderProfile()
    const firstName = screen.getByRole("textbox", { name: /First name/ })
    await user.clear(firstName)
    await user.type(firstName, "Profile draft")
    await user.click(screen.getByRole("button", { name: "Change password" }))
    const dialog = await screen.findByRole("dialog")
    await user.type(
      within(dialog).getByLabelText(/Current password/),
      "current"
    )
    await user.type(within(dialog).getByLabelText(/New password/), "new")
    await user.type(
      within(dialog).getByLabelText(/Confirm new password/),
      "new"
    )
    await user.click(
      within(dialog).getByRole("button", { name: "Change password" })
    )

    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith(
        "Password changed successfully."
      )
    )
    expect(clerkUpdatePassword).toHaveBeenCalledWith({
      currentPassword: "current",
      newPassword: "new",
      signOutOfOtherSessions: true,
    })
    expect(firstName).toHaveValue("Profile draft")
    expect(routerRefresh).not.toHaveBeenCalled()
    expect(updateMyProfile).not.toHaveBeenCalled()
  })

  it("shows safe localized feedback when reverification is canceled or Clerk fails", async () => {
    const user = userEvent.setup()
    renderProfile({}, "vi")
    const firstName = screen.getByRole("textbox", { name: /Tên/ })
    await user.clear(firstName)
    await user.type(firstName, "Bản nháp")
    await user.click(screen.getByRole("button", { name: "Đổi mật khẩu" }))
    const dialog = await screen.findByRole("dialog")
    expect(
      within(dialog).getByRole("button", {
        name: "Đóng hộp thoại đổi mật khẩu",
      })
    ).toBeVisible()
    expect(
      within(dialog).getByText(
        "Bạn vẫn sẽ đăng nhập trong phiên này. Các phiên khác sẽ bị đăng xuất."
      )
    ).toBeVisible()
    await user.type(
      within(dialog).getByLabelText(/Mật khẩu hiện tại/),
      "current"
    )
    await user.type(within(dialog).getByLabelText(/Mật khẩu mới/), "new")
    await user.type(
      within(dialog).getByLabelText(/Xác nhận mật khẩu mới/),
      "new"
    )

    clerkUpdatePassword.mockRejectedValueOnce({
      code: "reverification_cancelled",
    })
    await user.click(
      within(dialog).getByRole("button", { name: "Đổi mật khẩu" })
    )
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Bạn đã hủy xác minh. Mật khẩu chưa được thay đổi."
    )
    expect(toastSuccess).not.toHaveBeenCalled()

    clerkUpdatePassword.mockRejectedValueOnce(new Error("secret Clerk details"))
    await user.click(
      within(dialog).getByRole("button", { name: "Đổi mật khẩu" })
    )
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Không thể đổi mật khẩu. Hãy kiểm tra mật khẩu hiện tại và yêu cầu về mật khẩu mới rồi thử lại."
    )
    expect(screen.queryByText("secret Clerk details")).not.toBeInTheDocument()
    expect(toastSuccess).not.toHaveBeenCalled()
    expect(firstName).toHaveValue("Bản nháp")

    clerkUpdatePassword.mockResolvedValueOnce(undefined)
    await user.click(
      within(dialog).getByRole("button", { name: "Đổi mật khẩu" })
    )
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith(
        viDictionary.accountProfile.passwordChangeSuccess
      )
    )
    expect(firstName).toHaveValue("Bản nháp")
  })

  it("does not automatically repeat a password change after an uncertain response", async () => {
    const user = userEvent.setup()
    renderProfile()
    await user.click(screen.getByRole("button", { name: "Change password" }))
    const dialog = await screen.findByRole("dialog")
    await user.type(
      within(dialog).getByLabelText(/Current password/),
      "current"
    )
    await user.type(within(dialog).getByLabelText(/New password/), "new")
    await user.type(
      within(dialog).getByLabelText(/Confirm new password/),
      "new"
    )
    clerkUpdatePassword.mockRejectedValueOnce(new Error("response lost"))
    await user.click(
      within(dialog).getByRole("button", { name: "Change password" })
    )

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Could not change your password. Check your current password and the password requirements, then try again."
    )
    expect(getMe).toHaveBeenCalledTimes(1)
    expect(clerkUpdatePassword).toHaveBeenCalledTimes(1)
    expect(toastSuccess).not.toHaveBeenCalled()
  })

  it("guards against duplicate submits while the permission check is pending", async () => {
    const user = userEvent.setup()
    let resolveProfile: ((value: unknown) => void) | undefined
    vi.mocked(getMe).mockImplementation(
      () => new Promise((resolve) => (resolveProfile = resolve)) as never
    )
    renderProfile()
    await user.click(screen.getByRole("button", { name: "Change password" }))
    const dialog = await screen.findByRole("dialog")
    await user.type(
      within(dialog).getByLabelText(/Current password/),
      "current"
    )
    await user.type(within(dialog).getByLabelText(/New password/), "new")
    await user.type(
      within(dialog).getByLabelText(/Confirm new password/),
      "new"
    )
    const form = within(dialog)
      .getByLabelText(/Confirm new password/)
      .closest("form")!

    fireEvent.submit(form)
    fireEvent.submit(form)
    await waitFor(() => expect(getMe).toHaveBeenCalledTimes(1))
    resolveProfile?.({ id: 1 })

    await waitFor(() => expect(clerkUpdatePassword).toHaveBeenCalledTimes(1))
  })

  it("renders a static identity row, read-only account data, and accessible required fields", async () => {
    const user = userEvent.setup()
    renderProfile()

    expect(
      screen.getByRole("heading", {
        name: en.accountProfile.formTitle,
      })
    ).toBeVisible()
    expect(screen.getByRole("img", { name: "Miller Ada" })).toBeVisible()
    expect(
      screen.queryByText(/profile information used for your Signapse account/i)
    ).not.toBeInTheDocument()
    expect(screen.queryByText(/account role/i)).not.toBeInTheDocument()

    const email = screen.getByRole("textbox", {
      name: en.accountProfile.email,
    })
    expect(email).toHaveAttribute("readonly")
    expect(email).toHaveAttribute(
      "aria-describedby",
      "account-email-description"
    )
    expect(email).toHaveValue(initialData.email)

    expect(screen.getByRole("textbox", { name: /Last name/ })).toBeRequired()
    expect(screen.getByRole("textbox", { name: /First name/ })).toBeRequired()
    const dateOfBirth = screen.getByRole("button", { name: /Date of birth/i })
    expect(dateOfBirth).toHaveAttribute("type", "button")
    expect(dateOfBirth).toHaveTextContent("January 2, 1990")
    expect(dateOfBirth).toHaveAccessibleName(/Date of birth.*January 2, 1990/)
    expect(document.querySelector('input[type="date"]')).not.toBeInTheDocument()
    expect(screen.getByRole("textbox", { name: /Phone number/ })).toBeRequired()
    expect(
      screen.queryByRole("button", { name: /upload|delete|replace/i })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText(/billing|payment|package|plan|upgrade|subscription/i)
    ).not.toBeInTheDocument()

    dateOfBirth.focus()
    await user.keyboard("{Enter}")
    expect(screen.getByRole("grid")).toBeVisible()
    await user.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("grid")).toBeNull())
    expect(dateOfBirth).toHaveFocus()
    expect(updateMyProfile).not.toHaveBeenCalled()

    await user.clear(screen.getByRole("textbox", { name: /First name/ }))

    const firstName = screen.getByRole("textbox", { name: /First name/ })
    expect(firstName).toHaveAttribute(
      "aria-describedby",
      "account-first-name-error"
    )
    expect(screen.getByRole("alert")).toHaveTextContent(
      en.accountProfile.firstNameRequired
    )
  })

  it("localizes the selected birthday and calendar dropdowns", async () => {
    const user = userEvent.setup()
    renderProfile({}, "vi")

    const birthday = screen.getByRole("button", { name: /Ngày sinh/ })
    expect(birthday).toHaveTextContent("2 tháng 1, 1990")

    await user.click(birthday)
    const calendar = screen
      .getByRole("grid")
      .closest<HTMLElement>('[data-slot="calendar"]')!
    expect(
      within(calendar).getByRole("combobox", { name: "Chọn tháng" })
    ).toBeVisible()
    expect(
      within(calendar).getByRole("combobox", { name: "Chọn năm" })
    ).toBeVisible()
  })

  it("keeps leap-day selection in the API date-time without shifting it", async () => {
    const user = userEvent.setup()
    vi.mocked(updateMyProfile).mockResolvedValue({
      success: true,
      data: {} as never,
    })
    renderProfile()

    await selectBirthday("2000-02-29", user)
    expect(
      screen.getByRole("button", { name: /Date of birth/i })
    ).toHaveTextContent("February 29, 2000")

    await user.click(
      screen.getByRole("button", { name: en.accountProfile.saveChanges })
    )

    await waitFor(() => expect(updateMyProfile).toHaveBeenCalledTimes(1))
    expect(updateMyProfile).toHaveBeenCalledWith({
      firstName: initialData.firstName,
      lastName: initialData.lastName,
      birthday: "2000-02-29T00:00:00.000Z",
      phone: initialData.phoneNumber,
    })
  }, 10_000)

  it("accepts a date before 1900 without an age cutoff", async () => {
    const user = userEvent.setup()
    vi.mocked(updateMyProfile).mockResolvedValue({
      success: true,
      data: {} as never,
    })
    renderProfile()

    await selectBirthday("0001-01-01", user)
    expect(
      screen.getByRole("button", { name: /Date of birth/i })
    ).toHaveTextContent("January 1, 1")
    const save = screen.getByRole("button", {
      name: en.accountProfile.saveChanges,
    })
    await waitFor(() => expect(save).toBeEnabled())

    await user.click(save)
    await waitFor(() => expect(updateMyProfile).toHaveBeenCalledTimes(1))
    expect(updateMyProfile).toHaveBeenCalledWith({
      firstName: initialData.firstName,
      lastName: initialData.lastName,
      birthday: "0001-01-01T00:00:00.000Z",
      phone: initialData.phoneNumber,
    })
  }, 10_000)

  it("keeps the required error and disables future calendar dates", async () => {
    const user = userEvent.setup()
    renderProfile()

    const birthday = screen.getByRole("button", { name: /Date of birth/i })
    await user.click(birthday)
    await user.click(
      within(screen.getByRole("grid")).getByRole("button", {
        name: /January 2nd, 1990.*selected/,
      })
    )

    await waitFor(() => {
      expect(birthday).toHaveAttribute("aria-invalid", "true")
      expect(screen.getByRole("alert")).toHaveTextContent(
        en.accountProfile.dateOfBirthRequired
      )
    })
    expect(
      screen.getByRole("button", { name: en.accountProfile.saveChanges })
    ).toBeDisabled()

    await user.click(birthday)
    const today = new Date()
    const monthDays = new Date(
      today.getFullYear(),
      today.getMonth() + 1,
      0
    ).getDate()
    if (today.getDate() < monthDays) {
      const tomorrow = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() + 1
      )
      const monthName = new Intl.DateTimeFormat("en-US", {
        month: "long",
        timeZone: "UTC",
      }).format(tomorrow)
      await expect(
        within(screen.getByRole("grid")).getByRole("button", {
          name: new RegExp(
            `${monthName} ${tomorrow.getDate()}(?:st|nd|rd|th)?, ${today.getFullYear()}`
          ),
        })
      ).toBeDisabled()
    }
    expect(updateMyProfile).not.toHaveBeenCalled()
  }, 10_000)

  it("uses the UTC day across local timezone boundaries", async () => {
    const originalTimezone = process.env.TZ
    vi.useFakeTimers({ toFake: ["Date"] })

    try {
      for (const boundary of [
        {
          timezone: "Pacific/Kiritimati",
          now: "2026-10-17T12:30:00.000Z",
          localDay: 18,
          birthday: "2026-10-18",
          disabled: true,
        },
        {
          timezone: "Pacific/Honolulu",
          now: "2026-10-17T00:30:00.000Z",
          localDay: 16,
          birthday: "2026-10-17",
          disabled: false,
        },
      ]) {
        process.env.TZ = boundary.timezone
        vi.setSystemTime(new Date(boundary.now))
        expect(new Date().getDate()).toBe(boundary.localDay)

        const user = userEvent.setup({
          advanceTimers: (milliseconds) => vi.advanceTimersByTime(milliseconds),
        })
        renderProfile({ dateOfBirth: boundary.birthday })
        await user.type(
          screen.getByRole("textbox", { name: /Last name/ }),
          " Updated"
        )
        const save = screen.getByRole("button", {
          name: en.accountProfile.saveChanges,
        })
        if (boundary.disabled) {
          await waitFor(() => expect(save).toBeDisabled())
        } else {
          await waitFor(() => expect(save).toBeEnabled())
        }

        const birthday = screen.getByRole("button", {
          name: /Date of birth/i,
        })
        await user.click(birthday)
        const calendar = within(screen.getByRole("grid"))
        const calendarDay = calendar.getByRole("button", {
          name: new RegExp(
            `October ${Number(boundary.birthday.slice(-2))}(?:st|nd|rd|th)?, 2026`
          ),
        })
        if (boundary.disabled) {
          expect(calendarDay).toBeDisabled()
        } else {
          expect(calendarDay).toBeEnabled()
        }
        cleanup()
      }
    } finally {
      cleanup()
      vi.useRealTimers()
      if (originalTimezone === undefined) {
        delete process.env.TZ
      } else {
        process.env.TZ = originalTimezone
      }
    }
  }, 10_000)

  it("restores dirty edits without mutation and normalizes a successful update", async () => {
    const user = userEvent.setup()
    let resolveUpdate: (() => void) | undefined
    vi.mocked(updateMyProfile).mockImplementation(
      () =>
        new Promise<Awaited<ReturnType<typeof updateMyProfile>>>((resolve) => {
          resolveUpdate = () => resolve({ success: true, data: {} as never })
        })
    )
    renderProfile()

    const firstName = screen.getByRole("textbox", { name: /First name/ })
    const restore = screen.getByRole("button", {
      name: en.accountProfile.restore,
    })
    const birthday = screen.getByRole("button", { name: /Date of birth/ })
    const save = screen.getByRole("button", {
      name: en.accountProfile.saveChanges,
    })
    expect(restore).toBeDisabled()
    expect(save).toBeDisabled()

    await user.clear(firstName)
    await user.type(firstName, "  Ada Prime  ")
    await selectBirthday("2000-02-29", user)
    expect(birthday).toHaveTextContent("February 29, 2000")
    expect(restore).toBeEnabled()
    expect(save).toBeEnabled()

    await user.click(restore)
    expect(firstName).toHaveValue(initialData.firstName)
    expect(birthday).toHaveTextContent("January 2, 1990")
    expect(restore).toBeDisabled()
    expect(save).toBeDisabled()
    expect(updateMyProfile).not.toHaveBeenCalled()

    await user.clear(firstName)
    await user.type(firstName, "  Ada Prime  ")
    await user.click(save)
    await waitFor(() => expect(updateMyProfile).toHaveBeenCalledTimes(1))
    expect(birthday).toBeDisabled()
    expect(updateMyProfile).toHaveBeenCalledWith({
      firstName: "Ada Prime",
      lastName: initialData.lastName,
      birthday: `${initialData.dateOfBirth}T00:00:00.000Z`,
      phone: initialData.phoneNumber,
    })
    expect(save).toBeDisabled()
    expect(restore).toBeDisabled()

    await user.click(save)
    expect(updateMyProfile).toHaveBeenCalledTimes(1)

    resolveUpdate?.()
    await waitFor(() => expect(routerRefresh).toHaveBeenCalledTimes(1))
    expect(firstName).toHaveValue("Ada Prime")
    expect(save).toBeDisabled()
    expect(restore).toBeDisabled()
    expect(toastSuccess).toHaveBeenCalledWith(en.accountProfile.updateSuccess)
  }, 10_000)

  it("closes an open birthday picker while a save is pending", async () => {
    const user = userEvent.setup()
    let resolveUpdate: (() => void) | undefined
    vi.mocked(updateMyProfile).mockImplementation(
      () =>
        new Promise<Awaited<ReturnType<typeof updateMyProfile>>>((resolve) => {
          resolveUpdate = () => resolve({ success: true, data: {} as never })
        })
    )
    renderProfile()

    const firstName = screen.getByRole("textbox", { name: /First name/ })
    const birthday = screen.getByRole("button", { name: /Date of birth/ })
    await user.type(firstName, " Prime")
    await user.click(birthday)
    expect(screen.getByRole("grid")).toBeVisible()

    fireEvent.submit(birthday.closest("form")!)
    await waitFor(() => expect(updateMyProfile).toHaveBeenCalledTimes(1))

    expect(screen.queryByRole("grid")).not.toBeInTheDocument()
    expect(birthday).toBeDisabled()
    expect(updateMyProfile).toHaveBeenCalledWith({
      firstName: "Ada Prime",
      lastName: initialData.lastName,
      birthday: `${initialData.dateOfBirth}T00:00:00.000Z`,
      phone: initialData.phoneNumber,
    })

    await user.click(birthday)
    expect(screen.queryByRole("grid")).not.toBeInTheDocument()
    resolveUpdate?.()
    await waitFor(() => expect(routerRefresh).toHaveBeenCalledTimes(1))
    expect(birthday).toHaveTextContent("January 2, 1990")
  }, 10_000)

  it("retains failed edits and exposes localized recovery feedback", async () => {
    const user = userEvent.setup()
    vi.mocked(updateMyProfile).mockResolvedValue({
      success: false,
      error: "backend detail that must not reach the UI",
    })
    renderProfile()

    const lastName = screen.getByRole("textbox", { name: /Last name/ })
    await user.clear(lastName)
    await user.type(lastName, "  Miller Updated  ")
    await user.click(
      screen.getByRole("button", { name: en.accountProfile.saveChanges })
    )

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(en.accountProfile.updateError)
    )
    expect(lastName).toHaveValue("  Miller Updated  ")
    expect(
      screen.getByRole("button", { name: en.accountProfile.restore })
    ).toBeEnabled()
    expect(screen.queryByText(/backend detail/i)).not.toBeInTheDocument()
  })
})
