import type { KeywordPageQuery } from "@/app/lib/definitions"

export type AssetType = "COMMODITY" | "CRYPTO" | "FX" | "INDEX" | string

export interface AssetQuery extends KeywordPageQuery {
  name?: string
  symbol?: string
}

export interface AssetListResponse {
  id: number
  name: string
  symbol: string
  type: AssetType
  pricePrecision?: number | null
}

export interface AssetResponse extends AssetListResponse {
  createdDate: string
  lastModifiedDate: string
}
