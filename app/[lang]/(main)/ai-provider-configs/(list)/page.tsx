import { redirect } from "next/navigation"
import { Suspense } from "react"
import { ListSkeleton } from "./page-skeleton"

import { getAiProviderConfigs } from "@/app/api/ai-provider-configs/action"
import { AI_PROVIDER_CONFIG_PERMISSIONS } from "@/app/lib/ai-provider-configs/permissions"
import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
import { getServerDictionary } from "@/app/lib/i18n/server"
import { parsePaginationQuery } from "@/app/lib/pagination/query"
import { buildSortQuery } from "@/app/lib/utils"
import { AccessDenied } from "@/components/access-denied"

import { AiProviderConfigListPage } from "../ai-provider-config-list"

interface PageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

export default async function AiProviderConfigsPage({
  searchParams,
}: PageProps) {
  const dictionary = await getServerDictionary()

  return (
    <>
      <h1 className="sr-only">{dictionary.navigation.aiProviders}</h1>
      <Suspense fallback={<ListSkeleton dictionary={dictionary} />}>
        <AiProviderConfigsContent
          searchParamsPromise={searchParams}
          dictionary={dictionary}
        />
      </Suspense>
    </>
  )
}

async function AiProviderConfigsContent({
  searchParamsPromise,
  dictionary,
}: {
  searchParamsPromise: Promise<{ [key: string]: string | string[] | undefined }>
  dictionary: Dictionary
}) {
  const resolvedParams = await searchParamsPromise
  const sortValue = Array.isArray(resolvedParams.sort)
    ? resolvedParams.sort[0]
    : resolvedParams.sort
  const sort = sortValue === "id_asc" ? "id_asc" : "id_desc"
  const { page, size } = parsePaginationQuery(resolvedParams)

  let providerPage: Awaited<ReturnType<typeof getAiProviderConfigs>>
  try {
    // The protected list endpoint owns read access; /me can fail independently.
    providerPage = await getAiProviderConfigs({
      page: page - 1,
      size,
      sort: buildSortQuery(sort),
      filter: "",
    })
  } catch (error: unknown) {
    if (error instanceof Error && "status" in error && error.status === 403) {
      return (
        <AccessDenied
          description={dictionary.aiProviderConfigs.readDenied}
          permission={AI_PROVIDER_CONFIG_PERMISSIONS.read}
        />
      )
    }
    throw error
  }

  const lastPage = Math.max(
    providerPage.totalElements > 0 ? providerPage.totalPages : 1,
    1
  )
  if (page > lastPage) {
    const normalizedParams = new URLSearchParams()
    for (const [key, value] of Object.entries(resolvedParams)) {
      const values = Array.isArray(value)
        ? value
        : value === undefined
          ? []
          : [value]
      values.forEach((entry) => normalizedParams.append(key, entry))
    }
    normalizedParams.set("page", lastPage.toString())
    redirect(`?${normalizedParams.toString()}`)
  }

  return <AiProviderConfigListPage providerPage={providerPage} />
}
