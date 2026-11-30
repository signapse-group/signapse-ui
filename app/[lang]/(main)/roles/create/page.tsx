import { ArrowLeft } from "lucide-react"

import { getServerDictionary } from "@/app/lib/i18n/server"
import { hasPermission } from "@/app/lib/permissions"
import { getCurrentPermissions } from "@/app/lib/permissions-server"
import { ROLE_CREATE_PERMISSION } from "@/app/lib/roles/permissions"
import { AccessDenied } from "@/components/access-denied"
import { LocalizedLink } from "@/components/localized-link"
import { buttonVariants } from "@/components/ui/button"

import { RoleCreateForm } from "../role-create-form"

export default async function CreateRolePage() {
  const [permissions, dictionary] = await Promise.all([
    getCurrentPermissions(),
    getServerDictionary(),
  ])

  if (!hasPermission(permissions, ROLE_CREATE_PERMISSION)) {
    return (
      <AccessDenied
        heading={dictionary.roles.createTitle}
        title={dictionary.errors.accessDeniedTitle}
        description={dictionary.roles.createDenied}
        permission={ROLE_CREATE_PERMISSION}
      />
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center">
        <LocalizedLink
          href="/roles"
          className={buttonVariants({ variant: "secondary", size: "sm" })}
        >
          <ArrowLeft data-icon="inline-start" />
          {dictionary.common.back}
        </LocalizedLink>
      </div>

      <RoleCreateForm />
    </div>
  )
}
