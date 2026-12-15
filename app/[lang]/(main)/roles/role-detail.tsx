"use client"

import { ArrowLeft } from "lucide-react"
import { useState } from "react"

import { useLocalization } from "@/app/lib/i18n/provider"
import type {
  PermissionResponse,
  RoleResponse,
} from "@/app/lib/roles/definitions"
import { LocalizedLink } from "@/components/localized-link"
import { buttonVariants } from "@/components/ui/button"

import { RoleInformation } from "./role-information"
import { RolePermissions } from "./role-permissions"

interface RoleDetailPageProps {
  role: RoleResponse
  permissionCatalog?: PermissionResponse[]
  canEditPermissions?: boolean
  permissionCatalogLoadFailed?: boolean
  canEditRoleInformation?: boolean
}

export function RoleDetailPage({
  role,
  permissionCatalog,
  canEditPermissions,
  permissionCatalogLoadFailed,
  canEditRoleInformation = false,
}: RoleDetailPageProps) {
  const { dictionary } = useLocalization()
  const [savedRoleName, setSavedRoleName] = useState<{
    key: string
    name: string
  } | null>(null)
  const title = savedRoleName?.key === role.key ? savedRoleName.name : role.name

  return (
    <div className="mx-auto flex w-full max-w-2xl min-w-0 flex-col gap-5">
      <LocalizedLink
        href="/roles"
        className={`${buttonVariants({ variant: "secondary", size: "sm" })} self-start`}
      >
        <ArrowLeft data-icon="inline-start" />
        {dictionary.common.back}
      </LocalizedLink>

      <h1 className="text-2xl font-semibold tracking-tight break-words">
        {title}
      </h1>

      <RoleInformation
        key={`information-${role.key}`}
        role={role}
        canEdit={canEditRoleInformation}
        onSaved={(name) => setSavedRoleName({ key: role.key, name })}
      />

      <RolePermissions
        key={`permissions-${role.key}`}
        role={role}
        permissionCatalog={permissionCatalog}
        canEditPermissions={canEditPermissions}
        permissionCatalogLoadFailed={permissionCatalogLoadFailed}
      />
    </div>
  )
}
