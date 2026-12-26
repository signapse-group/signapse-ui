"use client"

import { useClerk, useSignIn, useSignUp } from "@clerk/nextjs"
import { isClerkAPIResponseError } from "@clerk/nextjs/errors"
import { ArrowLeft, Eye, EyeOff } from "lucide-react"
import { useEffect, useRef, useState, type FormEvent } from "react"

import { useCookieSettings } from "@/components/cookie-settings-context"
import { useLocalization } from "@/app/lib/i18n/provider"
import { LocalizedLink } from "@/components/localized-link"
import { LanguageSelector } from "@/components/language-selector"
import { ModeToggle } from "@/components/mode-toggle"
import {
  AppFormShell,
  AppFormShellBody,
  AppFormShellFooter,
} from "@/components/app-form-shell"
import {
  Field,
  FieldGroup,
  FieldSet,
  FieldLabel,
  FieldError,
} from "@/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Spinner } from "@/components/ui/spinner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

import { VerificationCode } from "./verification-code"

type Step =
  "login" | "register" | "forgot" | "reset" | "verify" | "device" | "recovery"
type Props = { mode: "sign-in" | "sign-up"; dashboardHref: string }

async function check(request: Promise<{ error: unknown }>) {
  const { error } = await request
  if (error) throw error
}

function errorKey(error: unknown) {
  const code = isClerkAPIResponseError(error)
    ? error.errors[0]?.code
    : error && typeof error === "object" && "code" in error
      ? error.code
      : null
  if (typeof code !== "string") return "error"
  if (
    code === "form_identifier_not_found" ||
    code === "form_password_incorrect" ||
    code === "form_param_password_incorrect"
  )
    return "invalid"
  if (code === "form_identifier_exists") return "taken"
  if (code.startsWith("form_password_")) return "weak"
  if (code.includes("code_incorrect") || code.includes("verification_expired"))
    return "badCode"
  if (code === "form_param_format_invalid") return "badEmail"
  if (code.includes("rate_limit") || code.includes("too_many")) return "limit"
  return "error"
}

export function AuthPanel({ mode, dashboardHref }: Props) {
  const {
    locale,
    dictionary: {
      auth: { access: t },
      cookies,
      common,
    },
  } = useLocalization()
  const openCookies = useCookieSettings()
  const { loaded } = useClerk()
  const { signIn } = useSignIn()
  const { signUp } = useSignUp()
  const initial = mode === "sign-up" ? "register" : "login"
  const [step, setStep] = useState<Step>(initial)
  const [email, setEmail] = useState("")
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ReturnType<typeof errorKey> | null>(null)
  const invalid =
    error === "weak"
      ? "password"
      : error === "taken" || error === "badEmail"
        ? "email"
        : error === "badCode"
          ? "code"
          : null
  useEffect(() => {
    if (error && !busy)
      document.getElementById(invalid ?? "auth-error")?.focus()
  }, [busy, error, invalid])
  function validation(field: string) {
    return {
      "aria-invalid": invalid === field,
      "aria-describedby": invalid === field ? "auth-error" : undefined,
    }
  }
  const feedback = error ? (
    <FieldError id="auth-error" tabIndex={-1}>
      {t[error]}
    </FieldError>
  ) : null
  const [strength, setStrength] = useState<number | null>(null)
  const passwordInput = useRef<HTMLInputElement>(null)
  async function updateStrength() {
    const input = passwordInput.current
    if (!input?.value) return setStrength(null)
    try {
      const { passwordScore } = await import("./password-score")
      if (input === passwordInput.current && input.value)
        setStrength(passwordScore(input.value))
    } catch {
      // The optional meter must not prevent Clerk from validating the password.
      setStrength(null)
    }
  }
  const [sent, setSent] = useState(false)
  const verifying =
    step === "verify" || step === "device" || step === "recovery"
  const entry = step === "login" || step === "register"
  const title = step === "recovery" ? "verify" : step
  const hint = verifying
    ? t.verifyHint
    : step === "forgot"
      ? t.forgotHint
      : step === "reset"
        ? t.resetHint
        : step === "login"
          ? t.loginHint
          : t.registerHint
  const action = verifying
    ? t.confirm
    : step === "forgot"
      ? t.send
      : step === "reset"
        ? t.save
        : t[title]
  const navigate = ({
    decorateUrl,
  }: {
    decorateUrl: (url: string) => string
  }) => {
    window.location.assign(decorateUrl(dashboardHref))
  }

  function go(next: Step) {
    setError(null)
    setSent(false)
    setVisible(false)
    setStrength(null)
    setStep(next)
  }

  async function run(operation: () => Promise<void>) {
    if (busy || !loaded) return
    setBusy(true)
    setError(null)
    setSent(false)
    try {
      await operation()
    } catch (e) {
      const key = errorKey(e)
      setError(step === "forgot" && key === "invalid" ? "badEmail" : key)
    } finally {
      setBusy(false)
    }
  }

  async function sendCode(target: "verify" | "device" | "recovery") {
    if (target === "verify") await check(signUp.verifications.sendEmailCode())
    else if (target === "device") await check(signIn.mfa.sendEmailCode())
    else await check(signIn.resetPasswordEmailCode.sendCode())
  }

  async function finishLogin() {
    if (signIn.status === "complete")
      return check(signIn.finalize({ navigate }))
    if (
      signIn.status === "needs_client_trust" ||
      signIn.status === "needs_second_factor"
    ) {
      go("device")
      await sendCode("device")
    } else if (signIn.status === "needs_new_password") go("reset")
    else setError("error")
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const password = String(data.get("password") ?? "")
    const code = String(data.get("code") ?? "")
    if (verifying && !/^[0-9]{6}$/.test(code)) return setError("badCode")
    const identifier = email.trim()
    void run(async () => {
      switch (step) {
        case "login":
          await check(signIn.password({ identifier, password }))
          return finishLogin()
        case "register":
          await check(signUp.password({ emailAddress: identifier, password }))
          if (signUp.status === "complete")
            return check(signUp.finalize({ navigate }))
          go("verify")
          return sendCode("verify")
        case "verify":
          await check(signUp.verifications.verifyEmailCode({ code }))
          if (signUp.status === "complete")
            return check(signUp.finalize({ navigate }))
          return setError("error")
        case "forgot":
          await check(signIn.create({ identifier }))
          go("recovery")
          return sendCode("recovery")
        case "recovery":
          await check(signIn.resetPasswordEmailCode.verifyCode({ code }))
          return finishLogin()
        case "device":
          await check(signIn.mfa.verifyEmailCode({ code }))
          return finishLogin()
        case "reset":
          await check(
            signIn.resetPasswordEmailCode.submitPassword({ password })
          )
          return finishLogin()
      }
    })
  }

  return (
    <div className="flex min-w-0 flex-col">
      <header className="flex items-center justify-end gap-2 p-4 max-lg:absolute max-lg:top-0 max-lg:right-0 lg:p-6">
        <LanguageSelector disabled={busy || !entry} />
        <ModeToggle />
      </header>
      <div className="mx-auto flex w-full max-w-sm flex-1 items-center px-6 pb-10 sm:px-3 lg:pb-20">
        <AppFormShell
          width="sm"
          surface="plain"
          aria-labelledby="auth-title"
          title={
            <span id="auth-title" aria-live="polite" className="text-2xl">
              {t[title]}
            </span>
          }
          description={
            <>
              {hint}
              {verifying && (
                <strong className="block font-medium break-all text-foreground">
                  {email}
                </strong>
              )}
            </>
          }
        >
          <form
            method="post"
            onSubmit={submit}
            aria-busy={busy}
            onChange={() => {
              setError(null)
              setSent(false)
            }}
          >
            <AppFormShellBody surface="plain">
              <FieldSet disabled={busy}>
                <FieldGroup>
                  {!invalid && feedback}
                  {(entry || step === "forgot") && (
                    <Field data-invalid={invalid === "email"}>
                      <FieldLabel htmlFor="email">{t.email}</FieldLabel>
                      <Input
                        className="h-9 max-sm:min-h-11 pointer-coarse:min-h-11"
                        id="email"
                        type="email"
                        name="email"
                        autoComplete="email"
                        required
                        placeholder={t.emailExample}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        {...validation("email")}
                      />
                      {invalid === "email" && feedback}
                    </Field>
                  )}
                  {(entry || step === "reset") && (
                    <Field key={step} data-invalid={invalid === "password"}>
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <FieldLabel htmlFor="password">
                          {step === "reset" ? t.newPassword : t.password}
                        </FieldLabel>
                        {step === "login" && (
                          <Button
                            type="button"
                            variant="link"
                            size="xs"
                            className="px-0"
                            onClick={() => go("forgot")}
                          >
                            {t.forgot}
                          </Button>
                        )}
                      </div>
                      <InputGroup className="h-9 max-sm:min-h-11 pointer-coarse:min-h-11">
                        <InputGroupInput
                          className="h-full"
                          ref={passwordInput}
                          onChange={
                            step === "register" ? updateStrength : undefined
                          }
                          id="password"
                          name="password"
                          type={visible ? "text" : "password"}
                          required
                          autoComplete={
                            step === "login"
                              ? "current-password"
                              : "new-password"
                          }
                          placeholder={
                            step === "login"
                              ? t.enterPassword
                              : t.createPassword
                          }
                          {...validation("password")}
                          aria-describedby={
                            invalid === "password"
                              ? "auth-error"
                              : step === "register"
                                ? "password-guidance"
                                : undefined
                          }
                        />
                        <InputGroupAddon align="inline-end">
                          <InputGroupButton
                            size="icon-xs"
                            className="max-sm:size-9 pointer-coarse:size-9"
                            aria-label={visible ? t.hide : t.show}
                            onClick={() => setVisible(!visible)}
                          >
                            {visible ? <EyeOff /> : <Eye />}
                          </InputGroupButton>
                        </InputGroupAddon>
                      </InputGroup>
                      {step === "register" && (
                        <div
                          id="password-guidance"
                          className="flex flex-col gap-1.5 text-xs text-muted-foreground"
                        >
                          {strength !== null && (
                            <div aria-hidden className="flex gap-1">
                              {[1, 2, 3, 4].map((n) => (
                                <span
                                  key={n}
                                  className={`h-1 flex-1 rounded-full ${n > Math.max(1, strength) ? "bg-muted" : strength < 2 ? "bg-destructive" : strength === 2 ? "bg-muted-foreground" : "bg-positive-action"}`}
                                />
                              ))}
                            </div>
                          )}
                          <div className="flex flex-wrap justify-between gap-1">
                            <span>{t.passwordHint}</span>
                            <span role="status">
                              {strength !== null &&
                                [
                                  t.weakScore,
                                  t.weakScore,
                                  t.fairScore,
                                  t.goodScore,
                                  t.strongScore,
                                ][strength]}
                            </span>
                          </div>
                        </div>
                      )}
                      {invalid === "password" && feedback}
                    </Field>
                  )}
                  {verifying && (
                    <Field data-invalid={invalid === "code"}>
                      <FieldLabel htmlFor="code">{t.code}</FieldLabel>
                      <VerificationCode
                        invalid={invalid === "code"}
                        placeholder={t.codeExample}
                      />
                      {invalid === "code" && feedback}
                      {sent && (
                        <p
                          role="status"
                          className="text-sm text-muted-foreground"
                        >
                          {t.sent}
                        </p>
                      )}
                    </Field>
                  )}
                  {step === "register" && (
                    <div id="clerk-captcha" className="empty:hidden" />
                  )}
                  <Button
                    type="submit"
                    size="lg"
                    aria-busy={busy}
                    disabled={!loaded || busy}
                    className="w-full max-sm:min-h-11 pointer-coarse:min-h-11"
                  >
                    {busy ? (
                      <>
                        <Spinner data-icon="inline-start" aria-hidden />
                        {common.loading}
                      </>
                    ) : (
                      action
                    )}
                  </Button>
                </FieldGroup>
              </FieldSet>
            </AppFormShellBody>
            <AppFormShellFooter
              surface="plain"
              className="items-center sm:justify-center"
            >
              <div className="flex flex-wrap items-center justify-center gap-2">
                {entry ? (
                  <p className="text-sm text-muted-foreground">
                    {step === "login" ? t.first : t.existing}{" "}
                    <LocalizedLink
                      className="font-medium text-foreground underline-offset-4 hover:underline"
                      href={step === "login" ? "/sign-up" : "/sign-in"}
                    >
                      {step === "login" ? t.signUp : t.login}
                    </LocalizedLink>
                  </p>
                ) : (
                  <>
                    <Button
                      type="button"
                      disabled={busy}
                      variant="link"
                      onClick={() =>
                        void run(async () => {
                          if (mode === "sign-up") await check(signUp.reset())
                          else await check(signIn.reset())
                          go(initial)
                        })
                      }
                    >
                      <ArrowLeft data-icon="inline-start" />
                      {mode === "sign-up" ? t.edit : t.back}
                    </Button>
                    {verifying && (
                      <Button
                        type="button"
                        variant="link"
                        disabled={busy}
                        onClick={() =>
                          void run(async () => {
                            await sendCode(step)
                            setSent(true)
                          })
                        }
                      >
                        {t.resend}
                      </Button>
                    )}
                  </>
                )}
              </div>
            </AppFormShellFooter>
          </form>
          <div className="flex flex-wrap items-center justify-center gap-x-4 text-xs text-muted-foreground">
            <a
              className="underline underline-offset-4 hover:text-foreground"
              href={`https://signapse.cloud/${locale}/privacy-policy`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t.privacy}
            </a>
            {openCookies && (
              <button
                type="button"
                className="min-h-9 cursor-pointer underline underline-offset-4 hover:text-foreground"
                onClick={(e) => openCookies(e.currentTarget)}
              >
                {cookies.title}
              </button>
            )}
          </div>
        </AppFormShell>
      </div>
    </div>
  )
}
