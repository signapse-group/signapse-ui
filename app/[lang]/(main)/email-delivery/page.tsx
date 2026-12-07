import { Suspense } from "react"
import { EmailDeliverySkeleton } from "./page-skeleton"

import { getSmtpConfiguration } from "@/app/api/smtp-configuration/action"
import { getServerDictionary } from "@/app/lib/i18n/server"
import { hasPermission } from "@/app/lib/permissions"
import { getCurrentPermissions } from "@/app/lib/permissions-server"
import {
  SMTP_CONFIGURATION_MANAGE_PERMISSION,
  SMTP_CONFIGURATION_READ_PERMISSION,
} from "@/app/lib/smtp-configuration/permissions"
import { AccessDenied } from "@/components/access-denied"

import { SmtpConfigurationForm } from "./smtp-configuration-form"

export default async function EmailDeliveryPage() {
  const [permissions, dictionary] = await Promise.all([
    getCurrentPermissions(),
    getServerDictionary(),
  ])

  if (!hasPermission(permissions, SMTP_CONFIGURATION_READ_PERMISSION)) {
    return (
      <AccessDenied
        description={dictionary.smtpConfiguration.readDenied}
        permission={SMTP_CONFIGURATION_READ_PERMISSION}
      />
    )
  }

  const canManage = hasPermission(
    permissions,
    SMTP_CONFIGURATION_MANAGE_PERMISSION
  )

  return (
    <Suspense fallback={<EmailDeliverySkeleton dictionary={dictionary} />}>
      <EmailDeliveryContent canManage={canManage} />
    </Suspense>
  )
}

async function EmailDeliveryContent({ canManage }: { canManage: boolean }) {
  const configuration = await getSmtpConfiguration()

  return (
    <SmtpConfigurationForm
      configuration={configuration}
      canManage={canManage}
    />
  )
}
