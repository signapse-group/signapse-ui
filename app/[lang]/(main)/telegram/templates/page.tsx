import { Suspense } from "react"
import { getStarters, listTemplates } from "@/app/api/telegram/templates"
import { loadEditorCatalog } from "./editor/load-catalog"
import { getServerDictionary } from "@/app/lib/i18n/server"
import { hasPermission } from "@/app/lib/permissions"
import { getCurrentMe } from "@/app/lib/permissions-server"
import {
  getTelegramSectionAccess,
  getTelegramScheduleActionAccess,
  getTelegramTemplateAccess,
  TELEGRAM_TEMPLATE_READ_PERMISSION,
} from "@/app/lib/telegram/permissions"
import { AccessDenied } from "@/components/access-denied"
import { TemplateDashboard } from "./template-dashboard"
import { TemplateLibrary } from "./template-library"

export default async function TemplatesPage() {
  const [owner, dictionary] = await Promise.all([
    getCurrentMe(),
    getServerDictionary(),
  ])
  const permissions = owner?.permissions ?? []
  const access = getTelegramTemplateAccess(permissions)
  if (!owner?.id || !access.read) {
    return (
      <AccessDenied
        description={dictionary.telegramTemplates.denied}
        permission={TELEGRAM_TEMPLATE_READ_PERMISSION}
      />
    )
  }
  return (
    <Suspense
      fallback={
        <TemplateLibrary
          dictionary={{ telegramTemplates: dictionary.telegramTemplates }}
          access="loading"
        />
      }
    >
      <LibraryContent
        accountId={owner.id}
        canDelete={access.delete}
        canUse={hasPermission(permissions, "telegram-template:use")}
        canCreate={access.create}
        canUpdate={access.update}
        canReadSchedules={getTelegramSectionAccess(permissions).schedules}
        canCreateSchedule={
          getTelegramScheduleActionAccess(permissions).create &&
          hasPermission(permissions, "telegram-template:use")
        }
      />
    </Suspense>
  )
}

async function LibraryContent({
  accountId,
  ...access
}: {
  accountId: number
  canDelete: boolean
  canUse: boolean
  canCreate: boolean
  canUpdate: boolean
  canReadSchedules: boolean
  canCreateSchedule: boolean
}) {
  const [list, vi, en, editorCatalog] = await Promise.all([
    listTemplates(accountId, {}),
    getStarters(accountId, "VI"),
    getStarters(accountId, "EN"),
    access.canUpdate
      ? loadEditorCatalog(accountId)
      : { variables: null, languages: null },
  ])
  // Keep starter configurations on the server. Copying uses only the key and language.
  const illustrations = (result: typeof vi) =>
    "data" in result
      ? result.data.map(({ key, illustration }) => ({ key, illustration }))
      : null
  return (
    <TemplateDashboard
      key={accountId}
      accountId={accountId}
      {...access}
      list={list}
      editorCatalog={editorCatalog}
      examples={{ vi: illustrations(vi), en: illustrations(en) }}
    />
  )
}
