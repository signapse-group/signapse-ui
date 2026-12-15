"use server"

import { fetchAuthenticated } from "@/app/api/auth/action"
import { Page } from "@/app/lib/definitions"
import { buildKeywordParams } from "@/app/lib/utils"
import type {
  AssetListResponse,
  AssetQuery,
  AssetResponse,
} from "@/app/lib/assets/definitions"

export async function getAssets(
  searchParams: AssetQuery
): Promise<Page<AssetListResponse>> {
  const query = buildKeywordParams(searchParams)
  if (searchParams.name) query.set("name", searchParams.name)
  if (searchParams.symbol) query.set("symbol", searchParams.symbol)
  return fetchAuthenticated<Page<AssetListResponse>>(`/assets?${query}`)
}

export async function getAssetById(id: number): Promise<AssetResponse> {
  return fetchAuthenticated<AssetResponse>(`/assets/${id}`)
}
