import { getServerDictionary } from "@/app/lib/i18n/server"

import { CronjobListSkeleton } from "./page-skeleton"

export default async function Loading() {
  const dictionary = await getServerDictionary()
  return <CronjobListSkeleton label={dictionary.cronjobs.loadingList} />
}
