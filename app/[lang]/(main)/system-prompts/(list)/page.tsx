import { Suspense } from "react"
import { SystemPromptListSkeleton } from "./page-skeleton"

import { getSystemPrompts } from "@/app/api/system-prompts/action"
import { getServerDictionary } from "@/app/lib/i18n/server"
import { getCurrentPermissions } from "@/app/lib/permissions-server"
import { canReadSystemPrompts } from "@/app/lib/system-prompts/permissions"
import { AccessDenied } from "@/components/access-denied"

import { SystemPromptList } from "../system-prompt-list"

export default async function SystemPromptsPage() {
  const [permissions, dictionary] = await Promise.all([
    getCurrentPermissions(),
    getServerDictionary(),
  ])

  if (!canReadSystemPrompts(permissions)) {
    return (
      <AccessDenied
        description={dictionary.systemPrompts.readDenied}
        permission="system-prompt:read"
      />
    )
  }

  return (
    <Suspense fallback={<SystemPromptListSkeleton dictionary={dictionary} />}>
      <SystemPromptListContent />
    </Suspense>
  )
}

async function SystemPromptListContent() {
  const prompts = await getSystemPrompts()
  return <SystemPromptList prompts={prompts} />
}
