"use client"

import { useReverification, useSession, useUser } from "@clerk/nextjs"
import {
  isClerkAPIResponseError,
  isReverificationCancelledError,
} from "@clerk/nextjs/errors"
import { Eye, EyeOff, KeyRound, X } from "lucide-react"
import { useRef, useState, type ComponentProps, type FormEvent } from "react"
import { toast } from "sonner"

import { getMe } from "@/app/api/user/action"
import { useLocalization } from "@/app/lib/i18n/provider"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Spinner } from "@/components/ui/spinner"

type PasswordField = "currentPassword" | "newPassword" | "confirmPassword"
type PasswordUpdateResult = "updated" | "not-authorized"

type PasswordInputProps = Omit<
  ComponentProps<typeof InputGroupInput>,
  "type"
> & {
  visible: boolean
  visibilityLabel: string
  onToggleVisibility: () => void
}

// Keep the wrapped hint in the grid so typing never shifts the next field.
function PasswordInput({
  placeholder,
  disabled,
  visible,
  visibilityLabel,
  onToggleVisibility,
  ...props
}: PasswordInputProps) {
  return (
    <div className="group/password-control grid min-w-0 grid-cols-1">
      <InputGroup className="col-start-1 row-start-1 h-auto min-h-8">
        <InputGroupInput
          {...props}
          disabled={disabled}
          placeholder={placeholder}
          className="h-auto min-h-8 placeholder:text-transparent"
          type={visible ? "text" : "password"}
        />
        <InputGroupAddon align="inline-end" className="py-0">
          <InputGroupButton
            aria-label={visibilityLabel}
            className="pointer-coarse:size-11"
            disabled={disabled}
            onClick={onToggleVisibility}
            size="icon-sm"
            type="button"
          >
            {visible ? (
              <EyeOff aria-hidden="true" data-icon="inline-start" />
            ) : (
              <Eye aria-hidden="true" data-icon="inline-start" />
            )}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      <span
        aria-hidden="true"
        className="pointer-events-none invisible col-start-1 row-start-1 mr-12 self-center px-3 py-1 text-base leading-5 wrap-anywhere text-muted-foreground group-has-[:placeholder-shown]/password-control:visible md:text-sm"
      >
        {placeholder}
      </span>
    </div>
  )
}

export function ChangePasswordDialog() {
  const { dictionary } = useLocalization()
  const t = dictionary.accountProfile
  const { session } = useSession()
  const { user } = useUser()
  const [open, setOpen] = useState(false)
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [currentPasswordVisible, setCurrentPasswordVisible] = useState(false)
  const [newPasswordVisible, setNewPasswordVisible] = useState(false)
  const [confirmPasswordVisible, setConfirmPasswordVisible] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<PasswordField, string>>
  >({})
  const [formError, setFormError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const isSubmittingRef = useRef(false)
  const currentPasswordRef = useRef<HTMLInputElement>(null)
  const newPasswordRef = useRef<HTMLInputElement>(null)
  const confirmPasswordRef = useRef<HTMLInputElement>(null)

  const updatePasswordWithReverification = useReverification(
    async ({
      currentPassword,
      newPassword,
    }: Omit<
      PasswordValues,
      "confirmPassword"
    >): Promise<PasswordUpdateResult> => {
      async function updateForActiveUser(): Promise<PasswordUpdateResult> {
        try {
          const profile = await getMe()
          if (!profile || !user) {
            return "not-authorized"
          }
        } catch {
          return "not-authorized"
        }

        await user.updatePassword({
          currentPassword,
          newPassword,
          signOutOfOtherSessions: true,
        })

        return "updated"
      }
      try {
        return await updateForActiveUser()
      } catch (error) {
        if (
          !session ||
          !user ||
          session.user.id !== user.id ||
          user.twoFactorEnabled ||
          !isClerkAPIResponseError(error) ||
          !error.errors.some(
            ({ code }) => code === "session_reverification_required"
          )
        )
          throw error

        const verification = await session.startVerification({
          level: "first_factor",
        })
        if (
          verification.status !== "needs_first_factor" ||
          !verification.supportedFirstFactors?.some(
            ({ strategy }) => strategy === "password"
          )
        )
          throw error
        const result = await session.attemptFirstFactorVerification({
          strategy: "password",
          password: currentPassword,
        })
        if (result.status !== "complete") throw error
        return updateForActiveUser()
      }
    }
  )

  function resetPasswordForm() {
    setCurrentPassword("")
    setNewPassword("")
    setConfirmPassword("")
    setCurrentPasswordVisible(false)
    setNewPasswordVisible(false)
    setConfirmPasswordVisible(false)
    setFieldErrors({})
    setFormError(null)
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && isSubmittingRef.current) {
      return
    }

    setOpen(nextOpen)
    if (!nextOpen) {
      resetPasswordForm()
    }
  }

  function handleCurrentPasswordChange(value: string) {
    setCurrentPassword(value)
    setFieldErrors((current) => ({ ...current, currentPassword: undefined }))
    setFormError(null)
  }

  function handleNewPasswordChange(value: string) {
    setNewPassword(value)
    setFieldErrors((current) => ({
      ...current,
      newPassword: undefined,
      confirmPassword: undefined,
    }))
    setFormError(null)
  }

  function handleConfirmPasswordChange(value: string) {
    setConfirmPassword(value)
    setFieldErrors((current) => ({ ...current, confirmPassword: undefined }))
    setFormError(null)
  }

  function getValidationErrors(): Partial<Record<PasswordField, string>> {
    const errors: Partial<Record<PasswordField, string>> = {}

    if (currentPassword.length === 0) {
      errors.currentPassword = t.currentPasswordRequired
    }
    if (newPassword.length === 0) {
      errors.newPassword = t.newPasswordRequired
    } else if (currentPassword.length > 0 && newPassword === currentPassword) {
      errors.newPassword = t.passwordMustDiffer
    }
    if (confirmPassword.length === 0) {
      errors.confirmPassword = t.confirmPasswordRequired
    } else if (confirmPassword !== newPassword) {
      errors.confirmPassword = t.passwordsDoNotMatch
    }

    return errors
  }

  function focusFirstError(errors: Partial<Record<PasswordField, string>>) {
    if (errors.currentPassword) {
      currentPasswordRef.current?.focus()
    } else if (errors.newPassword) {
      newPasswordRef.current?.focus()
    } else if (errors.confirmPassword) {
      confirmPasswordRef.current?.focus()
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSubmittingRef.current) {
      return
    }

    setFormError(null)
    const errors = getValidationErrors()
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      focusFirstError(errors)
      return
    }

    isSubmittingRef.current = true
    setIsSubmitting(true)

    try {
      const result = await updatePasswordWithReverification({
        currentPassword,
        newPassword,
      })

      if (result === "not-authorized") {
        setFormError(t.passwordPermissionError)
        return
      }
      if (result !== "updated") {
        setFormError(t.passwordReverificationCanceled)
        return
      }

      toast.success(t.passwordChangeSuccess)
      setOpen(false)
      resetPasswordForm()
    } catch (error) {
      if (
        isClerkAPIResponseError(error) &&
        error.errors.some(({ code }) => code === "form_password_incorrect")
      ) {
        setFieldErrors({ currentPassword: t.currentPasswordIncorrect })
        return
      }
      setFormError(
        isReverificationCancelledError(error)
          ? t.passwordReverificationCanceled
          : t.passwordChangeError
      )
    } finally {
      isSubmittingRef.current = false
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button size="sm" type="button" variant="outline">
            <KeyRound data-icon="inline-start" />
            {t.changePassword}
          </Button>
        }
      />
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md"
        showCloseButton={false}
      >
        <DialogHeader>
          <DialogTitle className="pr-8">{t.changePassword}</DialogTitle>
          <DialogDescription>
            {t.changePasswordDialogDescription}
          </DialogDescription>
          <DialogClose
            disabled={isSubmitting}
            render={
              <Button
                aria-label={t.closePasswordDialog}
                className="absolute top-2 right-2"
                size="icon-sm"
                type="button"
                variant="ghost"
              />
            }
          >
            <X data-icon="inline-start" />
          </DialogClose>
        </DialogHeader>

        <form aria-busy={isSubmitting} noValidate onSubmit={handleSubmit}>
          <FieldGroup>
            {formError ? <FieldError>{formError}</FieldError> : null}

            <Field data-invalid={Boolean(fieldErrors.currentPassword)}>
              <FieldLabel htmlFor="account-current-password">
                {t.currentPassword}
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </FieldLabel>
              <PasswordInput
                ref={currentPasswordRef}
                aria-describedby={
                  fieldErrors.currentPassword
                    ? "account-current-password-error"
                    : undefined
                }
                aria-invalid={Boolean(fieldErrors.currentPassword)}
                autoComplete="current-password"
                autoCapitalize="none"
                disabled={isSubmitting}
                id="account-current-password"
                name="currentPassword"
                onChange={(event) =>
                  handleCurrentPasswordChange(event.currentTarget.value)
                }
                onToggleVisibility={() =>
                  setCurrentPasswordVisible((visible) => !visible)
                }
                placeholder={t.currentPasswordPlaceholder}
                required
                spellCheck={false}
                value={currentPassword}
                visibilityLabel={
                  currentPasswordVisible
                    ? t.hideCurrentPassword
                    : t.showCurrentPassword
                }
                visible={currentPasswordVisible}
              />
              {fieldErrors.currentPassword ? (
                <FieldError id="account-current-password-error">
                  {fieldErrors.currentPassword}
                </FieldError>
              ) : null}
            </Field>

            <Field data-invalid={Boolean(fieldErrors.newPassword)}>
              <FieldLabel htmlFor="account-new-password">
                {t.newPassword}
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </FieldLabel>
              <PasswordInput
                ref={newPasswordRef}
                aria-describedby={
                  fieldErrors.newPassword
                    ? "account-new-password-error"
                    : undefined
                }
                aria-invalid={Boolean(fieldErrors.newPassword)}
                autoComplete="new-password"
                autoCapitalize="none"
                disabled={isSubmitting}
                id="account-new-password"
                name="newPassword"
                onChange={(event) =>
                  handleNewPasswordChange(event.currentTarget.value)
                }
                onToggleVisibility={() =>
                  setNewPasswordVisible((visible) => !visible)
                }
                placeholder={t.newPasswordPlaceholder}
                required
                spellCheck={false}
                value={newPassword}
                visibilityLabel={
                  newPasswordVisible ? t.hideNewPassword : t.showNewPassword
                }
                visible={newPasswordVisible}
              />
              {fieldErrors.newPassword ? (
                <FieldError id="account-new-password-error">
                  {fieldErrors.newPassword}
                </FieldError>
              ) : null}
            </Field>

            <Field data-invalid={Boolean(fieldErrors.confirmPassword)}>
              <FieldLabel htmlFor="account-confirm-password">
                {t.confirmNewPassword}
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </FieldLabel>
              <PasswordInput
                ref={confirmPasswordRef}
                aria-describedby={
                  fieldErrors.confirmPassword
                    ? "account-confirm-password-error"
                    : undefined
                }
                aria-invalid={Boolean(fieldErrors.confirmPassword)}
                autoComplete="new-password"
                autoCapitalize="none"
                disabled={isSubmitting}
                id="account-confirm-password"
                name="confirmPassword"
                onChange={(event) =>
                  handleConfirmPasswordChange(event.currentTarget.value)
                }
                onToggleVisibility={() =>
                  setConfirmPasswordVisible((visible) => !visible)
                }
                placeholder={t.confirmNewPasswordPlaceholder}
                required
                spellCheck={false}
                value={confirmPassword}
                visibilityLabel={
                  confirmPasswordVisible
                    ? t.hideConfirmPassword
                    : t.showConfirmPassword
                }
                visible={confirmPasswordVisible}
              />
              {fieldErrors.confirmPassword ? (
                <FieldError id="account-confirm-password-error">
                  {fieldErrors.confirmPassword}
                </FieldError>
              ) : null}
            </Field>
          </FieldGroup>

          <DialogFooter className="mt-5 flex-col sm:flex-row">
            <DialogClose
              disabled={isSubmitting}
              render={<Button type="button" variant="outline" />}
            >
              {dictionary.common.cancel}
            </DialogClose>
            <Button
              aria-busy={isSubmitting}
              disabled={isSubmitting}
              type="submit"
            >
              {isSubmitting ? (
                <>
                  <Spinner data-icon="inline-start" />
                  {t.changePasswordPending}
                </>
              ) : (
                t.changePassword
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

interface PasswordValues {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}
