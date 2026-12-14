"use client"

import { Save } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import { Controller, useForm } from "react-hook-form"
import { toast } from "sonner"

import { assignManagedUserRole, updateManagedUser } from "@/app/api/user/action"
import { useLocalization } from "@/app/lib/i18n/provider"
import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
import type {
  UpdateManagedUserRequest,
  UserIdentity,
  UserListItem,
  UserRoleOption,
} from "@/app/lib/users/definitions"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"

interface UserFormDialogProps {
  open: boolean
  assignableRoles: UserRoleOption[]
  assignableRolesAvailable: boolean
  canUpdateProfile: boolean
  canAssignRole: boolean
  user: UserListItem | null
  onOpenChange: (open: boolean) => void
}

interface UserFormValues {
  firstName: string
  lastName: string
  phone: string
  birthday: string
}

interface RoleFormValues {
  roleId: string
}

type UserProfileField = keyof UpdateManagedUserRequest

const profileFields: UserProfileField[] = [
  "lastName",
  "firstName",
  "phone",
  "birthday",
]

function getFirstNonEmptyValue(...values: unknown[]) {
  for (const value of values) {
    if (value === null || value === undefined) {
      continue
    }

    const stringValue = String(value).trim()

    if (stringValue) {
      return stringValue
    }
  }

  return ""
}

function getDateInputValue(...values: unknown[]) {
  const value = getFirstNonEmptyValue(...values)

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value
  }

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return ""
  }

  const dateParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date)
  const year = dateParts.find((part) => part.type === "year")?.value
  const month = dateParts.find((part) => part.type === "month")?.value
  const day = dateParts.find((part) => part.type === "day")?.value

  return year && month && day ? `${year}-${month}-${day}` : ""
}

function getInitialValues(user: UserIdentity | null): UserFormValues {
  return {
    birthday: getDateInputValue(user?.birthday),
    firstName: user?.firstName ?? "",
    lastName: user?.lastName ?? "",
    phone:
      user?.phone === null || user?.phone === undefined
        ? ""
        : String(user.phone),
  }
}

function normalizeProfileValue(field: UserProfileField, value: string) {
  return field === "phone" ? value.replace(/\s/g, "") : value.trim()
}

function getProfileChanges(
  values: UserFormValues,
  baseline: UserFormValues
): UpdateManagedUserRequest {
  const changes: UpdateManagedUserRequest = {}

  for (const field of profileFields) {
    const value = normalizeProfileValue(field, values[field])
    const originalValue = normalizeProfileValue(field, baseline[field])

    if (value !== originalValue) {
      changes[field] = value
    }
  }

  return changes
}

function isValidBirthday(value: string, today: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }

  const date = new Date(`${value}T00:00:00.000Z`)

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value &&
    value <= today
  )
}

function getProfileFieldError(
  field: UserProfileField,
  value: string,
  today: string,
  users: Dictionary["users"]
) {
  if (field === "firstName" && !value) return users.firstNameRequired
  if (field === "lastName" && !value) return users.lastNameRequired
  if (field === "phone" && !/^\d{10}$/.test(value)) return users.phoneInvalid
  if (field === "birthday" && !isValidBirthday(value, today)) {
    return users.birthdayInvalid
  }

  return undefined
}

export function UserFormDialog({
  open,
  assignableRoles,
  assignableRolesAvailable,
  canUpdateProfile,
  canAssignRole,
  user,
  onOpenChange,
}: UserFormDialogProps) {
  const router = useRouter()
  const { dictionary } = useLocalization()
  const t = dictionary.users
  const initialValues = useMemo(() => getInitialValues(user), [user])
  const initialRoleId = user?.roleId?.toString() ?? ""
  const [savedRoleBaselines, setSavedRoleBaselines] = useState<
    Record<number, { initialRoleId: string; roleId: string }>
  >({})
  const savedRoleBaseline = user ? savedRoleBaselines[user.id] : undefined
  const roleBaselineId =
    savedRoleBaseline?.initialRoleId === initialRoleId
      ? savedRoleBaseline.roleId
      : initialRoleId
  const assignableRoleIds = new Set(assignableRoles.map((role) => role.id))
  const currentRoleOption =
    user?.roleId != null && user.role_name
      ? { id: user.roleId, name: user.role_name }
      : null
  const roleOptions =
    currentRoleOption && !assignableRoleIds.has(currentRoleOption.id)
      ? [currentRoleOption, ...assignableRoles]
      : assignableRoles
  const [savedProfileBaseline, setSavedProfileBaseline] = useState<{
    user: UserListItem
    values: UserFormValues
  } | null>(null)
  const profileBaseline =
    savedProfileBaseline?.user === user
      ? savedProfileBaseline.values
      : initialValues
  const profileForm = useForm<UserFormValues>({ defaultValues: initialValues })
  const roleForm = useForm<RoleFormValues>({
    defaultValues: { roleId: initialRoleId },
  })
  const isProfileSubmitting = profileForm.formState.isSubmitting
  const isProfileDirty = profileForm.formState.isDirty
  const isRoleSubmitting = roleForm.formState.isSubmitting
  const isSaving = isProfileSubmitting || isRoleSubmitting
  const profileChanges = getProfileChanges(
    profileForm.getValues(),
    profileBaseline
  )

  useEffect(() => {
    if (open) profileForm.reset(initialValues)
  }, [initialValues, open, profileForm])

  useEffect(() => {
    if (open) roleForm.reset({ roleId: roleBaselineId })
  }, [open, roleBaselineId, roleForm])

  async function onProfileSubmit(values: UserFormValues) {
    if (!user || !canUpdateProfile) {
      return
    }

    const changes = getProfileChanges(values, profileBaseline)
    profileForm.clearErrors()

    let firstInvalidField: UserProfileField | undefined
    const today = new Date().toISOString().slice(0, 10)

    for (const field of profileFields) {
      const value = changes[field]
      if (value === undefined) continue

      const message = getProfileFieldError(field, value, today, t)
      if (message) {
        profileForm.setError(field, { type: "validate", message })
        firstInvalidField ??= field
      }
    }

    if (firstInvalidField) {
      profileForm.setFocus(firstInvalidField)
      return
    }

    if (Object.keys(changes).length === 0) {
      return
    }

    const result = await updateManagedUser(user.id, changes)

    if (result.success) {
      const normalizedValues = getInitialValues(result.data)
      setSavedProfileBaseline({ user, values: normalizedValues })
      profileForm.reset(normalizedValues)
      toast.success(t.profileUpdateSuccess)
      router.refresh()
      return
    }

    toast.error(result.error)
  }

  async function onRoleSubmit(values: RoleFormValues) {
    if (!user || !canAssignRole || !assignableRolesAvailable) {
      return
    }

    const roleId = Number(values.roleId)
    if (
      !Number.isSafeInteger(roleId) ||
      !assignableRoles.some((role) => role.id === roleId)
    ) {
      roleForm.setError("roleId", { type: "validate", message: t.roleRequired })
      roleForm.setFocus("roleId")
      return
    }

    const result = await assignManagedUserRole(user.id, { roleId })

    if (result.success) {
      const assignedRoleId =
        assignableRoles.find((role) => role.name === result.data.role_name)
          ?.id ?? roleId
      setSavedRoleBaselines((current) => ({
        ...current,
        [user.id]: {
          initialRoleId,
          roleId: assignedRoleId.toString(),
        },
      }))
      roleForm.reset({ roleId: assignedRoleId.toString() })
      toast.success(t.roleUpdateSuccess)
      router.refresh()
      return
    }

    roleForm.reset({ roleId: roleBaselineId })
    toast.error(result.error)
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && isSaving) return
    onOpenChange(nextOpen)
  }

  function handleClose() {
    if (isSaving) return
    profileForm.reset(profileBaseline)
    roleForm.reset({ roleId: roleBaselineId })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        closeLabel={t.close}
        className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-2xl"
      >
        <DialogHeader>
          <DialogTitle>{t.updateTitle}</DialogTitle>
        </DialogHeader>

        <section aria-labelledby="user-profile-heading">
          <h3 id="user-profile-heading" className="mb-4 font-medium">
            {t.profileSection}
          </h3>

          <form
            aria-busy={isProfileSubmitting}
            onSubmit={profileForm.handleSubmit(onProfileSubmit)}
          >
            <FieldGroup>
              <Field data-disabled>
                <FieldLabel htmlFor="user-email">{t.emailLabel}</FieldLabel>
                <Input
                  id="user-email"
                  type="email"
                  value={user?.email ?? ""}
                  placeholder={t.emailPlaceholder}
                  disabled
                />
                <FieldDescription>
                  {t.emailReadOnlyDescription}
                </FieldDescription>
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Controller
                  name="lastName"
                  control={profileForm.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="user-last-name">
                        {t.lastNameLabel}
                      </FieldLabel>
                      <Input
                        {...field}
                        id="user-last-name"
                        autoComplete="family-name"
                        placeholder={t.lastNamePlaceholder}
                        aria-invalid={fieldState.invalid}
                        aria-describedby={
                          fieldState.error ? "user-last-name-error" : undefined
                        }
                        disabled={!canUpdateProfile || isSaving}
                        onChange={(event) => {
                          field.onChange(event)
                          if (fieldState.error) {
                            profileForm.clearErrors(field.name)
                          }
                        }}
                      />
                      {fieldState.invalid ? (
                        <FieldError
                          id="user-last-name-error"
                          errors={[fieldState.error]}
                        />
                      ) : null}
                    </Field>
                  )}
                />

                <Controller
                  name="firstName"
                  control={profileForm.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="user-first-name">
                        {t.firstNameLabel}
                      </FieldLabel>
                      <Input
                        {...field}
                        id="user-first-name"
                        autoComplete="given-name"
                        placeholder={t.firstNamePlaceholder}
                        aria-invalid={fieldState.invalid}
                        aria-describedby={
                          fieldState.error ? "user-first-name-error" : undefined
                        }
                        disabled={!canUpdateProfile || isSaving}
                        onChange={(event) => {
                          field.onChange(event)
                          if (fieldState.error) {
                            profileForm.clearErrors(field.name)
                          }
                        }}
                      />
                      {fieldState.invalid ? (
                        <FieldError
                          id="user-first-name-error"
                          errors={[fieldState.error]}
                        />
                      ) : null}
                    </Field>
                  )}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Controller
                  name="phone"
                  control={profileForm.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="user-phone">
                        {t.phoneLabel}
                      </FieldLabel>
                      <Input
                        {...field}
                        id="user-phone"
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel"
                        placeholder={t.phonePlaceholder}
                        aria-invalid={fieldState.invalid}
                        aria-describedby={
                          fieldState.error ? "user-phone-error" : undefined
                        }
                        disabled={!canUpdateProfile || isSaving}
                        onChange={(event) => {
                          field.onChange(event)
                          if (fieldState.error) {
                            profileForm.clearErrors(field.name)
                          }
                        }}
                      />
                      {fieldState.invalid ? (
                        <FieldError
                          id="user-phone-error"
                          errors={[fieldState.error]}
                        />
                      ) : null}
                    </Field>
                  )}
                />

                <Controller
                  name="birthday"
                  control={profileForm.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="user-birthday">
                        {t.birthdayLabel}
                      </FieldLabel>
                      <Input
                        {...field}
                        id="user-birthday"
                        type="date"
                        autoComplete="bday"
                        aria-invalid={fieldState.invalid}
                        aria-describedby={
                          fieldState.error ? "user-birthday-error" : undefined
                        }
                        disabled={!canUpdateProfile || isSaving}
                        onChange={(event) => {
                          field.onChange(event)
                          if (fieldState.error) {
                            profileForm.clearErrors(field.name)
                          }
                        }}
                      />
                      {fieldState.invalid ? (
                        <FieldError
                          id="user-birthday-error"
                          errors={[fieldState.error]}
                        />
                      ) : null}
                    </Field>
                  )}
                />
              </div>
            </FieldGroup>

            {canUpdateProfile ? (
              <DialogFooter className="mx-0 mt-5 mb-0 items-start justify-start border-0 bg-transparent p-0 sm:items-stretch sm:justify-start">
                <Button
                  type="submit"
                  disabled={
                    isSaving ||
                    !isProfileDirty ||
                    Object.keys(profileChanges).length === 0
                  }
                >
                  {isProfileSubmitting ? (
                    <>
                      <Spinner aria-hidden="true" data-icon="inline-start" />
                      <span aria-live="polite">{t.profileUpdatePending}</span>
                    </>
                  ) : (
                    <>
                      <Save data-icon="inline-start" />
                      {t.saveProfile}
                    </>
                  )}
                </Button>
              </DialogFooter>
            ) : null}
          </form>
        </section>

        {canAssignRole ? (
          <section className="mt-5 border-t pt-5" aria-label={t.roleLabel}>
            <form
              aria-busy={isRoleSubmitting}
              onSubmit={roleForm.handleSubmit(onRoleSubmit)}
            >
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
                <Controller
                  name="roleId"
                  control={roleForm.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="user-role">{t.roleLabel}</FieldLabel>
                      <Select
                        items={roleOptions.map((role) => ({
                          value: role.id.toString(),
                          label: role.name,
                          disabled:
                            !assignableRoleIds.has(role.id) &&
                            role.id !== currentRoleOption?.id,
                        }))}
                        value={field.value}
                        onValueChange={(value) => {
                          field.onChange(value ?? "")
                          if (fieldState.error) {
                            roleForm.clearErrors(field.name)
                          }
                        }}
                        disabled={!assignableRolesAvailable || isSaving}
                      >
                        <SelectTrigger
                          id="user-role"
                          ref={field.ref}
                          className="w-full"
                          aria-invalid={fieldState.invalid}
                          aria-describedby={
                            fieldState.error ? "user-role-error" : undefined
                          }
                        >
                          <SelectValue placeholder={t.rolePlaceholder} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            {roleOptions.map((role) => (
                              <SelectItem
                                key={role.id}
                                value={role.id.toString()}
                                disabled={
                                  !assignableRoleIds.has(role.id) &&
                                  role.id !== currentRoleOption?.id
                                }
                              >
                                {role.name}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                      {fieldState.invalid ? (
                        <FieldError
                          id="user-role-error"
                          errors={[fieldState.error]}
                        />
                      ) : null}
                      {!assignableRolesAvailable ? (
                        <FieldDescription>
                          {t.roleCatalogUnavailable}
                        </FieldDescription>
                      ) : null}
                    </Field>
                  )}
                />

                <Button
                  type="submit"
                  disabled={
                    !assignableRolesAvailable ||
                    isSaving ||
                    !roleForm.formState.isDirty ||
                    !roleForm.getValues("roleId")
                  }
                >
                  {isRoleSubmitting ? (
                    <>
                      <Spinner aria-hidden="true" data-icon="inline-start" />
                      <span aria-live="polite">{t.roleUpdatePending}</span>
                    </>
                  ) : (
                    <>
                      <Save data-icon="inline-start" />
                      {t.saveRole}
                    </>
                  )}
                </Button>
              </div>
            </form>
          </section>
        ) : null}

        <DialogFooter className="mx-0 mt-5 mb-0 border-0 bg-transparent p-0">
          <Button
            type="button"
            variant="ghost"
            onClick={handleClose}
            disabled={isSaving}
          >
            {t.close}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
