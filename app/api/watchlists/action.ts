"use server"

import { fetchAuthenticated } from "@/app/api/auth/action"
import { ActionResult, Page, SearchParams } from "@/app/lib/definitions"
import { getServerDictionary } from "@/app/lib/i18n/server"
import { queryParamsToString } from "@/app/lib/utils"
import {
  saveWorkspaceWatchlistChangesRequestSchema,
  type SaveWorkspaceWatchlistChangesRequest,
  type WorkspaceWatchlistAssetListItemResponse,
} from "@/app/lib/watchlists/definitions"

export async function getWorkspaceWatchlistAssets(
  searchParams: SearchParams
): Promise<Page<WorkspaceWatchlistAssetListItemResponse>> {
  return fetchAuthenticated<Page<WorkspaceWatchlistAssetListItemResponse>>(
    `/watchlists?${queryParamsToString(searchParams)}`
  )
}

export async function getAllWorkspaceWatchlistAssets(
  searchParams: SearchParams
): Promise<WorkspaceWatchlistAssetListItemResponse[]> {
  const firstPage = await getWorkspaceWatchlistAssets(searchParams)
  const assets = [...firstPage.content]

  for (let page = firstPage.number + 1; page < firstPage.totalPages; page++) {
    const nextPage = await getWorkspaceWatchlistAssets({
      ...searchParams,
      page,
    })
    assets.push(...nextPage.content)
  }

  return assets
}

export async function saveWorkspaceWatchlistChanges(
  request: SaveWorkspaceWatchlistChangesRequest
): Promise<ActionResult> {
  const dictionary = await getServerDictionary()
  const parsedRequest =
    saveWorkspaceWatchlistChangesRequestSchema.safeParse(request)

  if (!parsedRequest.success) {
    return { success: false, error: dictionary.watchlist.invalidChanges }
  }

  try {
    await fetchAuthenticated<void>("/watchlists/assets", {
      method: "PUT",
      body: JSON.stringify(parsedRequest.data),
    })

    return { success: true, data: undefined }
  } catch (error: unknown) {
    const errorMessage =
      error instanceof Error ? error.message : dictionary.watchlist.saveError
    return { success: false, error: errorMessage }
  }
}
