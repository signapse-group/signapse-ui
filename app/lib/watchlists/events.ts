export const WORKSPACE_WATCHLIST_ASSET_REMOVAL_REQUESTED_EVENT =
  "signapse:workspace-watchlist-asset-removal-requested"

export interface WorkspaceWatchlistAssetRemovalRequest {
  workspaceId: number
  assetIds: number[]
  proceed: () => void
}
