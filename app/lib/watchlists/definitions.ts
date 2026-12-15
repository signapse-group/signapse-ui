import { z } from "zod"

export type AssetType = "COMMODITY" | "CRYPTO" | "FX" | "INDEX" | string

export const saveWorkspaceWatchlistChangesRequestSchema = z
  .object({
    workspaceId: z.number().int().positive(),
    addAssetIds: z.array(z.number().int().positive()).max(100),
    removeAssetIds: z.array(z.number().int().positive()).max(100),
  })
  .refine(
    ({ addAssetIds, removeAssetIds }) =>
      !removeAssetIds.some((assetId) => addAssetIds.includes(assetId)),
    { message: "An asset cannot be added and removed in one change." }
  )
  .refine(
    ({ addAssetIds, removeAssetIds }) =>
      addAssetIds.length > 0 || removeAssetIds.length > 0,
    { message: "At least one asset change is required." }
  )

export type SaveWorkspaceWatchlistChangesRequest = z.infer<
  typeof saveWorkspaceWatchlistChangesRequestSchema
>

export interface WorkspaceWatchlistAssetListItemResponse {
  id: number
  assetId: number
  assetName: string
  assetSymbol: string
  assetType: AssetType
  createdDate: string
}
