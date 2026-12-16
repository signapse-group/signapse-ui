"use client"

import * as React from "react"
import { RefreshCwIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { saveWorkspaceWatchlistChanges } from "@/app/api/watchlists/action"
import type { AssetListResponse } from "@/app/lib/assets/definitions"
import { useLocalization } from "@/app/lib/i18n/provider"
import type { WorkspaceResponse } from "@/app/lib/workspaces/definitions"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"

import { AssetSelectionGrid } from "./asset-selection-grid"
import { useWatchlistLimit } from "./use-watchlist-limit"

interface WorkspaceWatchlistRecoveryProps {
  workspace: Pick<WorkspaceResponse, "id" | "name">
  canReadAsset: boolean
  canCreateWatchlist: boolean
}

export function WorkspaceWatchlistRecovery({
  workspace,
  canReadAsset,
  canCreateWatchlist,
}: WorkspaceWatchlistRecoveryProps) {
  const router = useRouter()
  const { dictionary, formatMessage } = useLocalization()
  const [selectedAssets, setSelectedAssets] = React.useState<
    AssetListResponse[]
  >([])
  const [saveError, setSaveError] = React.useState<string | null>(null)
  const [isPending, startTransition] = React.useTransition()
  const watchlistLimit = useWatchlistLimit(canCreateWatchlist)
  const [targetWorkspace] = React.useState(() => ({
    id: workspace.id,
    name: workspace.name,
  }))
  const canSave =
    canCreateWatchlist &&
    watchlistLimit.limit !== null &&
    selectedAssets.length > 0 &&
    selectedAssets.length <= watchlistLimit.limit &&
    selectedAssets.length <= 100 &&
    !isPending

  function handleSave() {
    if (!canSave) return
    if (selectedAssets.length > 100) {
      setSaveError(dictionary.watchlist.tooManyChanges)
      return
    }

    setSaveError(null)
    startTransition(async () => {
      try {
        const result = await saveWorkspaceWatchlistChanges({
          workspaceId: targetWorkspace.id,
          addAssetIds: selectedAssets.map((asset) => asset.id),
          removeAssetIds: [],
        })

        if (!result.success) {
          setSaveError(result.error)
          toast.error(result.error)
          return
        }

        toast.success(
          formatMessage(dictionary.watchlist.updated, {
            name: targetWorkspace.name,
          })
        )
        router.refresh()
      } catch (error: unknown) {
        const message =
          error instanceof Error
            ? error.message
            : dictionary.watchlist.saveError
        setSaveError(message)
        toast.error(message)
      }
    })
  }

  return (
    <Card className="mx-auto max-h-[max(26rem,calc(100svh-8.5rem))] w-full max-w-3xl gap-3 md:max-h-[max(26rem,calc(100svh-6rem))]">
      <CardHeader className="shrink-0 sm:px-6">
        <CardTitle>
          <h2 className="text-xl font-semibold tracking-tight wrap-anywhere">
            {formatMessage(dictionary.watchlist.recoveryTitle, {
              name: targetWorkspace.name,
            })}
          </h2>
        </CardTitle>
        <CardDescription>
          {dictionary.watchlist.recoveryDescription}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex min-h-0 min-w-0 flex-col gap-3 overflow-y-auto sm:px-6">
        {!canCreateWatchlist ? (
          <p className="rounded-lg border p-4 text-sm text-muted-foreground">
            {dictionary.watchlist.createPermissionRequired}
          </p>
        ) : null}

        {canCreateWatchlist && watchlistLimit.limit === null ? (
          <div
            role={watchlistLimit.error ? "alert" : "status"}
            className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm"
          >
            <span className="text-muted-foreground">
              {watchlistLimit.error ?? dictionary.watchlist.loadingLimit}
            </span>
            {watchlistLimit.error ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={watchlistLimit.retry}
              >
                <RefreshCwIcon data-icon="inline-start" />
                {dictionary.common.retry}
              </Button>
            ) : (
              <Spinner />
            )}
          </div>
        ) : null}

        {canCreateWatchlist && watchlistLimit.limit !== null ? (
          <AssetSelectionGrid
            selectedAssets={selectedAssets}
            onSelectedAssetsChange={(assets) => {
              setSelectedAssets(assets)
              setSaveError(null)
            }}
            initialAssetIds={[]}
            initialCount={0}
            limit={watchlistLimit.limit}
            canReadCatalog={canReadAsset}
            canAdd
            canRemove={false}
            disabled={isPending}
            compact
            scrollAreaClassName="max-h-none min-h-32"
          />
        ) : null}

        {saveError ? (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm"
          >
            <span className="text-destructive">{saveError}</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!canSave}
              onClick={handleSave}
            >
              {dictionary.common.retry}
            </Button>
          </div>
        ) : null}
      </CardContent>
      {canCreateWatchlist ? (
        <CardFooter className="shrink-0 justify-end bg-muted/20 py-2 sm:px-6">
          <Button
            type="button"
            className="h-auto min-h-11 max-w-full whitespace-normal sm:pointer-fine:min-h-8"
            disabled={!canSave}
            onClick={handleSave}
          >
            {isPending ? (
              <>
                <Spinner data-icon="inline-start" />
                {dictionary.watchlist.saving}
              </>
            ) : (
              dictionary.watchlist.saveList
            )}
          </Button>
        </CardFooter>
      ) : null}
    </Card>
  )
}
