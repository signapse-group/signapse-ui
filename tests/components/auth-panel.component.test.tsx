// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://localhost/"}
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { CookieSettings } from "@/components/cookie-settings"
import { AuthPanel } from "@/app/[lang]/(auth)/auth-panel"
import { en } from "@/app/lib/i18n/dictionaries/en"

// input-otp checks for a password manager badge on a timer. jsdom has no
// layout engine, so report the unobstructed OTP input while it is mounted.
document.elementFromPoint ??= () => document.querySelector("[data-input-otp]")

const ok = { error: null }
const method = () => vi.fn(async (): Promise<{ error: unknown }> => ok)
const signIn = {
  status: "complete",
  password: method(),
  finalize: method(),
  create: method(),
  reset: method(),
  mfa: { sendEmailCode: method(), verifyEmailCode: method() },
  resetPasswordEmailCode: {
    sendCode: method(),
    verifyCode: method(),
    submitPassword: method(),
  },
}
const signUp = {
  status: "missing_requirements",
  password: method(),
  finalize: method(),
  verifications: { sendEmailCode: method(), verifyEmailCode: method() },
}
vi.mock("@clerk/nextjs", () => ({
  useSignIn: () => ({ signIn }),
  useSignUp: () => ({ signUp }),
  useClerk: () => ({ loaded: true }),
}))
vi.mock("@/app/lib/i18n/provider", () => ({
  useLocalization: () => ({ dictionary: en, locale: "en" }),
}))
vi.mock("@/components/language-selector", () => ({
  LanguageSelector: () => null,
}))
vi.mock("@/components/mode-toggle", () => ({ ModeToggle: () => null }))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  signIn.status = "complete"
  signUp.status = "missing_requirements"
})
const t = en.auth.access
const email = "review@example.com"
function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}
function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }))
}
function start(mode: "sign-in" | "sign-up" = "sign-in") {
  render(<AuthPanel mode={mode} dashboardHref="/en" />)
  fill(t.email, email)
  fill(t.password, "test password")
}

it("keeps the localized sign-up link and blocks finalization on invalid credentials", async () => {
  start()
  expect(
    screen.getByRole("link", { name: t.signUp }).getAttribute("href")
  ).toBe("/en/sign-up")
  signIn.password.mockResolvedValueOnce({
    error: { code: "form_password_incorrect" },
  })
  click(t.login)
  expect((await screen.findByRole("alert")).textContent).toBe(t.invalid)
  expect(signIn.finalize).not.toHaveBeenCalled()
})
it("sends, resends and verifies a registration code before activating the session", async () => {
  start("sign-up")
  expect(screen.getByRole("link", { name: t.login }).getAttribute("href")).toBe(
    "/en/sign-in"
  )
  click(t.register)
  await screen.findByLabelText(t.code)
  const groups = document.querySelectorAll('[data-slot="input-otp-group"]')
  expect(groups).toHaveLength(2)
  for (const group of groups) expect(group.children).toHaveLength(3)
  expect(
    document.querySelector('[data-slot="input-otp-separator"]')
  ).toBeInTheDocument()
  expect(signUp.password).toHaveBeenCalledWith({
    emailAddress: email,
    password: "test password",
  })
  click(t.resend)
  await screen.findByText(t.sent)
  expect(signUp.verifications.sendEmailCode).toHaveBeenCalledTimes(2)
  expect(signUp.finalize).not.toHaveBeenCalled()
  signUp.status = "complete"
  fill(t.code, "123456")
  click(t.confirm)
  await waitFor(() => expect(signUp.finalize).toHaveBeenCalledOnce())
  expect(signUp.verifications.verifyEmailCode).toHaveBeenCalledWith({
    code: "123456",
  })
})
it("requires verification for a new device", async () => {
  signIn.status = "needs_client_trust"
  start()
  click(t.login)
  await screen.findByText(t.device)
  expect(signIn.mfa.sendEmailCode).toHaveBeenCalledOnce()
  expect(signIn.finalize).not.toHaveBeenCalled()
  signIn.status = "complete"
  fill(t.code, "123456")
  click(t.confirm)
  await waitFor(() => expect(signIn.finalize).toHaveBeenCalledOnce())
  expect(signIn.mfa.verifyEmailCode).toHaveBeenCalledWith({ code: "123456" })
})
it("accepts a new password only after the reset code is verified", async () => {
  start()
  click(t.forgot)
  click(t.send)
  await screen.findByLabelText(t.code)
  expect(signIn.create).toHaveBeenCalledWith({ identifier: email })
  expect(signIn.resetPasswordEmailCode.sendCode).toHaveBeenCalledOnce()
  signIn.resetPasswordEmailCode.verifyCode.mockResolvedValueOnce({
    error: { code: "form_code_incorrect" },
  })
  fill(t.code, "111111")
  click(t.confirm)
  await screen.findByText(t.badCode)
  expect(screen.getByLabelText(t.code)).toHaveFocus()
  expect(screen.getByLabelText(t.code)).toHaveAccessibleDescription(t.badCode)
  expect(screen.getByLabelText(t.code)).toHaveAttribute("aria-invalid", "true")
  expect(screen.queryByLabelText(t.newPassword)).toBeNull()
  signIn.status = "needs_new_password"
  fill(t.code, "123456")
  click(t.confirm)
  await screen.findByLabelText(t.newPassword)
  signIn.status = "complete"
  fill(t.newPassword, "new test password")
  click(t.save)
  await waitFor(() => expect(signIn.finalize).toHaveBeenCalledOnce())
  expect(signIn.resetPasswordEmailCode.submitPassword).toHaveBeenCalledWith({
    password: "new test password",
  })
})

it("provides local password feedback and links to the localized privacy policy", async () => {
  start("sign-up")
  expect(screen.getByRole("link", { name: t.privacy })).toHaveAttribute(
    "href",
    "https://signapse.cloud/en/privacy-policy"
  )
  fill(t.password, "123456")
  await screen.findByText(t.weakScore)
  expect(screen.getByLabelText(t.password)).toHaveAccessibleDescription(
    expect.stringContaining(t.passwordHint)
  )
  fill(t.password, "")
  expect(screen.queryByText(t.weakScore)).toBeNull()
  expect(signUp.password).not.toHaveBeenCalled()
})

it("opens cookie preferences from sign-in after dismissing the banner", async () => {
  vi.stubGlobal("PointerEvent", MouseEvent)
  const c = en.cookies
  render(
    <CookieSettings locale="en" copy={c}>
      <AuthPanel mode="sign-in" dashboardHref="/en" />
    </CookieSettings>
  )
  click(c.close)
  click(c.title)
  expect(await screen.findByRole("dialog", { name: c.title })).toBeVisible()
  expect(screen.getByRole("switch", { name: c.essential })).toHaveAttribute(
    "aria-disabled",
    "true"
  )
  click(c.reject)
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  expect(screen.queryByRole("region", { name: c.title })).toBeNull()
  click(c.title)
  fireEvent.click(await screen.findByRole("switch", { name: c.prefs }))
  click(c.save)
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  click(c.title)
  expect(await screen.findByRole("switch", { name: c.prefs })).toBeChecked()
  expect(screen.getByRole("switch", { name: c.analytics })).not.toBeChecked()
})
