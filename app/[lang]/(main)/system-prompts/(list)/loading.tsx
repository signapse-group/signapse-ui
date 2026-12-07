import { getServerDictionary } from "@/app/lib/i18n/server"

import { SystemPromptListSkeleton } from "./page-skeleton"

export default async function Loading() {
  const dictionary = await getServerDictionary()
  return <SystemPromptListSkeleton dictionary={dictionary} />
}
