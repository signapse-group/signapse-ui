"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useRouter } from "next/navigation"
import { useEffect, useMemo, useSyncExternalStore } from "react"
import { Controller, useForm } from "react-hook-form"
import { toast } from "sonner"
import * as z from "zod"

import { createRole } from "@/app/api/roles/action"
import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
import { useLocalization } from "@/app/lib/i18n/provider"
import type { CreateRoleRequest } from "@/app/lib/roles/definitions"
import { useLocalizedPath } from "@/components/localized-link"
import {
  AppFormShell,
  AppFormShellBody,
  AppFormShellFooter,
} from "@/components/app-form-shell"
import { Button } from "@/components/ui/button"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSet,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"

const subscribeClientReady = () => () => {}
const getClientReadySnapshot = () => true
const getServerReadySnapshot = () => false

const initialFormValues = { name: "", description: "" }

export function getRoleCreateFormSchema(dictionary: Dictionary) {
  return z.object({
    name: z
      .string()
      .max(255, dictionary.roles.displayNameTooLong)
      .trim()
      .min(1, dictionary.roles.displayNameRequired),
    description: z.string().trim(),
  })
}

type RoleCreateFormValues = z.infer<ReturnType<typeof getRoleCreateFormSchema>>

export function RoleCreateForm() {
  const router = useRouter()
  const { dictionary } = useLocalization()
  const rolesPath = useLocalizedPath("/roles")
  const schema = useMemo(
    () => getRoleCreateFormSchema(dictionary),
    [dictionary]
  )
  const form = useForm<RoleCreateFormValues>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(schema as any),
    defaultValues: initialFormValues,
  })

  const isSubmitting = form.formState.isSubmitting
  const nameError = form.formState.errors.name
  const isHydrated = useSyncExternalStore(
    subscribeClientReady,
    getClientReadySnapshot,
    getServerReadySnapshot
  )
  const isBusy = !isHydrated || isSubmitting

  useEffect(() => {
    if (!isBusy && nameError?.type === "server") {
      form.setFocus("name")
    }
  }, [form, isBusy, nameError])

  async function onSubmit(data: RoleCreateFormValues) {
    const request: CreateRoleRequest = {
      name: data.name.trim(),
      ...(data.description.trim()
        ? { description: data.description.trim() }
        : {}),
    }
    const result = await createRole(request)

    if (result.success) {
      toast.success(dictionary.roles.createSuccess)
      router.push(rolesPath)
      router.refresh()
      return
    }

    if (result.field === "name") {
      form.setError(
        "name",
        { type: "server", message: result.error }
      )
      return
    }

    toast.error(result.error || dictionary.roles.createError)
  }

  return (
    <AppFormShell
      title={dictionary.roles.createTitle}
      description={dictionary.roles.createPermissionsNote}
      width="lg"
    >
      <form onSubmit={form.handleSubmit(onSubmit)} aria-busy={isBusy}>
        <AppFormShellBody>
          <FieldSet>
            <FieldGroup>
              <Controller
                name="name"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="role-display-name">
                      {dictionary.roles.displayNameLabel}{" "}
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </FieldLabel>
                    <Input
                      {...field}
                      onChange={(event) => {
                        field.onChange(event)
                        if (fieldState.error?.type === "server") {
                          form.clearErrors("name")
                        }
                      }}
                      id="role-display-name"
                      aria-invalid={fieldState.invalid}
                      aria-required="true"
                      aria-describedby={
                        fieldState.invalid ? "role-display-name-error" : undefined
                      }
                      autoComplete="off"
                      maxLength={255}
                      placeholder={dictionary.roles.displayNamePlaceholder}
                      disabled={isBusy}
                    />
                    {fieldState.invalid ? (
                      <FieldError
                        id="role-display-name-error"
                        errors={[fieldState.error]}
                      />
                    ) : null}
                  </Field>
                )}
              />

              <Controller
                name="description"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="role-description">
                      {dictionary.roles.descriptionOptionalLabel}
                    </FieldLabel>
                    <Textarea
                      {...field}
                      id="role-description"
                      aria-invalid={fieldState.invalid}
                      aria-describedby={
                        fieldState.invalid ? "role-description-error" : undefined
                      }
                      placeholder={dictionary.roles.descriptionPlaceholder}
                      disabled={isBusy}
                    />
                    {fieldState.invalid ? (
                      <FieldError
                        id="role-description-error"
                        errors={[fieldState.error]}
                      />
                    ) : null}
                  </Field>
                )}
              />
            </FieldGroup>
          </FieldSet>
        </AppFormShellBody>

        <AppFormShellFooter className="sm:justify-start">
          <div className="flex flex-wrap gap-3">
            <Button disabled={isBusy} type="submit">
              {isBusy ? (
                <>
                  <Spinner
                    aria-label={
                      isHydrated
                        ? dictionary.roles.createPending
                        : dictionary.common.loading
                    }
                    data-icon="inline-start"
                  />
                  {isHydrated
                    ? dictionary.roles.createPending
                    : dictionary.common.loading}
                </>
              ) : (
                dictionary.roles.createTitle
              )}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => router.push(rolesPath)}
              disabled={isBusy}
            >
              {dictionary.common.cancel}
            </Button>
          </div>
        </AppFormShellFooter>
      </form>
    </AppFormShell>
  )
}
