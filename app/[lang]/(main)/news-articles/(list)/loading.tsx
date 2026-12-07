import { getServerDictionary } from "@/app/lib/i18n/server"

import { NewsArticleListSkeleton } from "./page-skeleton"

export default async function Loading() {
  const dictionary = await getServerDictionary()
  return <NewsArticleListSkeleton dictionary={dictionary} />
}
