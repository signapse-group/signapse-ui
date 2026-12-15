"use client"

import { useRef, useState, useTransition, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { updateRoleInformation } from "@/app/api/roles/action"
import { useLocalization } from "@/app/lib/i18n/provider"
import type { RoleResponse } from "@/app/lib/roles/definitions"
import { AppFormShellFooter } from "@/components/app-form-shell"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"

interface RoleInformationProps {
  role: RoleResponse
  canEdit: boolean
  onSaved: (name: string) => void
}

export function RoleInformation({
  role,
  canEdit,
  onSaved,
}: RoleInformationProps) {
  const { dictionary } = useLocalization()
  const t = dictionary.roles
  const isEditable = canEdit && role.roleType === "CUSTOM"

  return (
    <Card className="pb-0">
      <CardHeader>
        <h2 className="text-base leading-snug font-medium">
          {t.roleInformation}
        </h2>
      </CardHeader>
      {isEditable ? (
        <RoleInformationForm role={role} onSaved={onSaved} />
      ) : (
        <CardContent>
          <dl className="grid min-w-0 gap-5">
            <RoleKeyField roleKey={role.key} label={t.roleKeyLabel} />
            <RoleInformationField
              label={t.displayNameLabel}
              value={role.name}
            />
            <RoleInformationField
              label={t.descriptionLabel}
              value={role.description || t.noDescription}
            />
          </dl>
        </CardContent>
      )}
    </Card>
  )
}

function RoleInformationForm({
  role,
  onSaved,
}: {
  role: RoleResponse
  onSaved: (name: string) => void
}) {
  const router = useRouter()
  const { dictionary } = useLocalization()
  const t = dictionary.roles
  const [name, setName] = useState(role.name)
  const [description, setDescription] = useState(role.description ?? "")
  const [savedName, setSavedName] = useState(role.name)
  const [savedDescription, setSavedDescription] = useState(
    role.description ?? ""
  )
  const [nameError, setNameError] = useState<string>()
  const [isPending, startTransition] = useTransition()
  const nameInputRef = useRef<HTMLInputElement>(null)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isPending) return

    const normalizedName = name.trim()
    if (!normalizedName) {
      setNameError(t.displayNameRequired)
      nameInputRef.current?.focus()
      return
    }
    if (normalizedName.length > 255) {
      setNameError(t.displayNameTooLong)
      nameInputRef.current?.focus()
      return
    }

    startTransition(async () => {
      const result = await updateRoleInformation(role.key, {
        name: normalizedName,
        description: description.trim() || null,
      }).catch(() => undefined)

      if (!result) {
        toast.error(t.updateInformationError)
        return
      }
      if (!result.success) {
        if (result.field === "name") {
          setNameError(result.error)
          nameInputRef.current?.focus()
        } else {
          toast.error(result.error || t.updateInformationError)
        }
        return
      }

      setName(result.data.name)
      setDescription(result.data.description ?? "")
      setSavedName(result.data.name)
      setSavedDescription(result.data.description ?? "")
      setNameError(undefined)
      onSaved(result.data.name)
      toast.success(t.updateInformationSuccess)
      router.refresh()
    })
  }

  function handleCancel() {
    setName(savedName)
    setDescription(savedDescription)
    setNameError(undefined)
  }

  return (
    <form onSubmit={handleSubmit} aria-busy={isPending}>
      <CardContent className="grid min-w-0 gap-5 py-6">
        <dl>
          <RoleKeyField roleKey={role.key} label={t.roleKeyLabel} />
        </dl>
        <FieldGroup>
          <Field data-invalid={Boolean(nameError)}>
            <FieldLabel htmlFor="role-display-name">
              {t.displayNameLabel}
              <span aria-hidden="true" className="text-destructive">
                *
              </span>
            </FieldLabel>
            <Input
              ref={nameInputRef}
              id="role-display-name"
              value={name}
              onChange={(event) => {
                setName(event.target.value)
                setNameError(undefined)
              }}
              aria-invalid={Boolean(nameError)}
              aria-required="true"
              aria-describedby={
                nameError ? "role-display-name-error" : undefined
              }
              autoComplete="off"
              maxLength={255}
              placeholder={t.displayNamePlaceholder}
              disabled={isPending}
            />
            {nameError ? (
              <FieldError id="role-display-name-error">{nameError}</FieldError>
            ) : null}
          </Field>
          <Field>
            <FieldLabel htmlFor="role-description">
              {t.descriptionOptionalLabel}
            </FieldLabel>
            <Textarea
              id="role-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={t.descriptionPlaceholder}
              disabled={isPending}
            />
          </Field>
        </FieldGroup>
      </CardContent>
      <AppFormShellFooter className="sm:justify-start">
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={isPending}>
            {isPending ? (
              <>
                <Spinner
                  aria-label={t.savingInformation}
                  data-icon="inline-start"
                />
                {t.savingInformation}
              </>
            ) : (
              t.saveInformation
            )}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={handleCancel}
            disabled={isPending}
          >
            {dictionary.common.cancel}
          </Button>
        </div>
      </AppFormShellFooter>
    </form>
  )
}

function RoleKeyField({ roleKey, label }: { roleKey: string; label: string }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
      <dd className="min-w-0">
        <Badge
          variant="secondary"
          className="max-w-full font-mono text-xs break-all whitespace-normal"
        >
          {roleKey}
        </Badge>
      </dd>
    </div>
  )
}

function RoleInformationField({
  label,
  value,
}: {
  label: string
  value: string
}) {
  return (
    <div className="grid min-w-0 gap-1.5">
      <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words whitespace-pre-wrap">{value}</dd>
    </div>
  )
}
