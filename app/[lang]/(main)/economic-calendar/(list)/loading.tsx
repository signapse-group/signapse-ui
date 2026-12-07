import { getServerDictionary } from "@/app/lib/i18n/server"

import { EconomicCalendarListSkeleton } from "./page-skeleton"

export default async function Loading() {
  const dictionary = await getServerDictionary()
  return <EconomicCalendarListSkeleton dictionary={dictionary} />
}
