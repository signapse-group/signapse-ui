"use client"

import * as React from "react"
import { FolderOpenIcon, RefreshCwIcon, ShieldAlertIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { getMe } from "@/app/api/user/action"
import {
  getWorkspaceWatchlistAssets,
  saveWorkspaceWatchlistChanges,
} from "@/app/api/watchlists/action"
import type { AssetListResponse } from "@/app/lib/assets/definitions"
import { useLocalization } from "@/app/lib/i18n/provider"
import { CURRENT_WORKSPACE_CHANGED_EVENT } from "@/app/lib/workspaces/events"
import type { WorkspaceResponse } from "@/app/lib/workspaces/definitions"
import {
  WORKSPACE_WATCHLIST_ASSET_REMOVAL_REQUESTED_EVENT,
  type WorkspaceWatchlistAssetRemovalRequest,
} from "@/app/lib/watchlists/events"
import { AlertDialog } from "@/components/ui/alert-dialog"
import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Spinner } from "@/components/ui/spinner"

import { AssetSelectionGrid } from "./asset-selection-grid"
import { useWatchlistLimit } from "./use-watchlist-limit"

const WATCHLIST_PAGE_SIZE = 200

type DialogOpenChangeDetails = Parameters<
  NonNullable<React.ComponentProps<typeof Dialog>["onOpenChange"]>
>[1]

type WorkspaceTarget = Pick<WorkspaceResponse, "id" | "name">

interface WorkspaceWatchlistEditorProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  workspace: WorkspaceTarget | null
  canReadAsset: boolean
  canReadWatchlist: boolean
  canCreateWatchlist: boolean
  canDeleteWatchlist: boolean
}

function mapWorkspaceWatchlistAssets(
  items: Awaited<ReturnType<typeof getWorkspaceWatchlistAssets>>["content"]
): AssetListResponse[] {
  return items.map((item) => ({
    id: item.assetId,
    name: item.assetName,
    symbol: item.assetSymbol,
    type: item.assetType,
  }))
}

function mergeUniqueAssets(
  currentAssets: AssetListResponse[],
  nextAssets: AssetListResponse[]
) {
  const assetsById = new Map(
    currentAssets.map((asset) => [asset.id, asset] as const)
  )
  nextAssets.forEach((asset) => assetsById.set(asset.id, asset))
  return Array.from(assetsById.values())
}

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback
}

export function WorkspaceWatchlistEditor({
  open,
  onOpenChange,
  workspace,
  canReadAsset,
  canReadWatchlist,
  canCreateWatchlist,
  canDeleteWatchlist,
}: WorkspaceWatchlistEditorProps) {
  const router = useRouter()
  const { dictionary, formatMessage, formatNumber } = useLocalization()
  const watchlistLoadErrorFallback = dictionary.watchlist.loadErrorFallback
  const [isPending, startTransition] = React.useTransition()
  const [isLoading, setIsLoading] = React.useState(false)
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [saveError, setSaveError] = React.useState<string | null>(null)
  const [discardOpen, setDiscardOpen] = React.useState(false)
  const [targetWorkspace, setTargetWorkspace] =
    React.useState<WorkspaceTarget | null>(null)
  const [loadedWorkspaceId, setLoadedWorkspaceId] = React.useState<
    number | null
  >(null)
  const [initialAssets, setInitialAssets] = React.useState<AssetListResponse[]>(
    []
  )
  const [selectedAssets, setSelectedAssets] = React.useState<
    AssetListResponse[]
  >([])
  const loadRequestIdRef = React.useRef(0)
  const loadedWorkspaceIdRef = React.useRef<number | null>(null)
  const wasOpenRef = React.useRef(false)

  const canReadWorkspaceWatchlist = !!targetWorkspace && canReadWatchlist
  const isDirty = React.useMemo(() => {
    if (initialAssets.length !== selectedAssets.length) return true
    const initialIds = new Set(initialAssets.map((asset) => asset.id))
    return selectedAssets.some((asset) => !initialIds.has(asset.id))
  }, [initialAssets, selectedAssets])
  const watchlistLimit = useWatchlistLimit(open && canReadWorkspaceWatchlist)

  React.useEffect(() => {
    if (!open) {
      wasOpenRef.current = false
      return
    }
    if (wasOpenRef.current) return

    wasOpenRef.current = true
    loadRequestIdRef.current += 1
    loadedWorkspaceIdRef.current = null
    setLoadedWorkspaceId(null)
    setTargetWorkspace(
      workspace ? { id: workspace.id, name: workspace.name } : null
    )
    setInitialAssets([])
    setSelectedAssets([])
    setLoadError(null)
    setSaveError(null)
  }, [open, workspace])

  const loadWorkspaceWatchlistState = React.useCallback(async () => {
    if (!targetWorkspace || !canReadWorkspaceWatchlist) return
    if (
      loadedWorkspaceIdRef.current !== targetWorkspace.id &&
      workspace?.id !== targetWorkspace.id
    ) {
      setLoadError(dictionary.watchlist.workspaceChangedWhileLoading)
      setIsLoading(false)
      return
    }

    const requestId = ++loadRequestIdRef.current
    setIsLoading(true)
    setLoadError(null)
    setSaveError(null)

    try {
      const loadedAssets: AssetListResponse[] = []
      let page = 0
      let totalPages = 1
      let totalElements: number | null = null

      while (page < totalPages) {
        const response = await getWorkspaceWatchlistAssets({
          page,
          size: WATCHLIST_PAGE_SIZE,
          sort: [{ field: "createdDate", direction: "desc" }],
        })
        if (requestId !== loadRequestIdRef.current) return

        if (
          !Array.isArray(response?.content) ||
          !Number.isInteger(response.totalPages) ||
          response.totalPages < 0 ||
          !Number.isInteger(response.totalElements) ||
          response.totalElements < 0 ||
          typeof response.last !== "boolean" ||
          (totalElements !== null && totalElements !== response.totalElements)
        ) {
          throw new Error(watchlistLoadErrorFallback)
        }

        totalElements ??= response.totalElements
        totalPages = response.totalPages
        loadedAssets.push(...mapWorkspaceWatchlistAssets(response.content))

        if (response.last) break
        if (response.content.length === 0 || page + 1 >= totalPages) {
          throw new Error(watchlistLoadErrorFallback)
        }
        page += 1
      }

      if (totalElements === null || loadedAssets.length !== totalElements) {
        throw new Error(watchlistLoadErrorFallback)
      }

      // `/watchlists` is current-scoped; verify its origin after every page is read.
      let currentWorkspaceId: number | null
      try {
        currentWorkspaceId = (await getMe()).currentWorkspace?.id ?? null
      } catch {
        throw new Error(watchlistLoadErrorFallback)
      }
      if (requestId !== loadRequestIdRef.current) return
      if (currentWorkspaceId !== targetWorkspace.id) {
        throw new Error(dictionary.watchlist.workspaceChangedWhileLoading)
      }

      const assets = mergeUniqueAssets([], loadedAssets)
      loadedWorkspaceIdRef.current = targetWorkspace.id
      setLoadedWorkspaceId(targetWorkspace.id)
      setInitialAssets(assets)
      setSelectedAssets(assets)
    } catch (error: unknown) {
      if (requestId !== loadRequestIdRef.current) return
      setLoadError(getErrorMessage(error, watchlistLoadErrorFallback))
      setInitialAssets([])
      setSelectedAssets([])
    } finally {
      if (requestId === loadRequestIdRef.current) setIsLoading(false)
    }
  }, [
    canReadWorkspaceWatchlist,
    dictionary.watchlist.workspaceChangedWhileLoading,
    targetWorkspace,
    watchlistLoadErrorFallback,
    workspace?.id,
  ])

  React.useEffect(() => {
    if (!open || !canReadWorkspaceWatchlist || !targetWorkspace) return
    const timeoutId = window.setTimeout(() => {
      if (loadedWorkspaceIdRef.current !== targetWorkspace.id) {
        void loadWorkspaceWatchlistState()
      }
    })

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [
    canReadWorkspaceWatchlist,
    loadWorkspaceWatchlistState,
    open,
    targetWorkspace,
  ])

  React.useEffect(() => {
    if (!open || !targetWorkspace) return

    const handleWorkspaceChanged = (event: Event) => {
      const { workspaceId } = (event as CustomEvent<{ workspaceId: number }>)
        .detail
      if (
        workspaceId !== targetWorkspace.id &&
        loadedWorkspaceIdRef.current !== targetWorkspace.id &&
        isLoading
      ) {
        loadRequestIdRef.current += 1
        setIsLoading(false)
        setLoadError(dictionary.watchlist.workspaceChangedWhileLoading)
      }
    }

    window.addEventListener(
      CURRENT_WORKSPACE_CHANGED_EVENT,
      handleWorkspaceChanged
    )
    return () =>
      window.removeEventListener(
        CURRENT_WORKSPACE_CHANGED_EVENT,
        handleWorkspaceChanged
      )
  }, [
    dictionary.watchlist.workspaceChangedWhileLoading,
    isLoading,
    open,
    targetWorkspace,
  ])

  function handleDialogOpenChange(
    nextOpen: boolean,
    eventDetails: DialogOpenChangeDetails
  ) {
    if (nextOpen) {
      onOpenChange(true)
      return
    }

    if (isPending) {
      eventDetails?.cancel()
      return
    }
    if (isDirty) {
      eventDetails?.cancel()
      setDiscardOpen(true)
      return
    }

    loadRequestIdRef.current += 1
    onOpenChange(false)
  }

  function handleDiscardChanges() {
    setDiscardOpen(false)
    setSelectedAssets([...initialAssets])
    loadRequestIdRef.current += 1
    onOpenChange(false)
  }

  function handleSelectedAssetsChange(nextAssets: AssetListResponse[]) {
    setSelectedAssets(nextAssets)
    setSaveError(null)
  }

  function handleSave() {
    if (
      !targetWorkspace ||
      !canReadWorkspaceWatchlist ||
      loadedWorkspaceIdRef.current !== targetWorkspace.id ||
      isPending
    ) {
      return
    }

    const initialIds = new Set(initialAssets.map((asset) => asset.id))
    const selectedIds = new Set(selectedAssets.map((asset) => asset.id))
    const removeAssetIds = initialAssets
      .filter((asset) => !selectedIds.has(asset.id))
      .map((asset) => asset.id)
    const addAssetIds = selectedAssets
      .filter((asset) => !initialIds.has(asset.id))
      .map((asset) => asset.id)

    if (addAssetIds.length === 0 && removeAssetIds.length === 0) return
    if (
      (addAssetIds.length > 0 && !canCreateWatchlist) ||
      (removeAssetIds.length > 0 && !canDeleteWatchlist)
    ) {
      return
    }
    if (selectedAssets.length === 0) {
      setSaveError(dictionary.watchlist.emptySelectionNotice)
      return
    }
    if (addAssetIds.length > 100 || removeAssetIds.length > 100) {
      setSaveError(dictionary.watchlist.tooManyChanges)
      return
    }

    const limit = watchlistLimit.limit
    if (
      addAssetIds.length > 0 &&
      limit !== null &&
      selectedAssets.length > limit
    ) {
      setSaveError(
        formatMessage(dictionary.watchlist.limitExceeded, {
          limit: formatNumber(limit),
        })
      )
      return
    }
    if (addAssetIds.length > 0 && limit === null) {
      setSaveError(dictionary.watchlist.limitLoadError)
      return
    }

    setSaveError(null)
    let saveStarted = false
    const proceed = () => {
      if (saveStarted) return
      saveStarted = true
      startTransition(async () => {
        try {
          const result = await saveWorkspaceWatchlistChanges({
            workspaceId: targetWorkspace.id,
            addAssetIds,
            removeAssetIds,
          })
          if (!result.success) {
            setSaveError(result.error)
            toast.error(result.error)
            return
          }

          setSaveError(null)
          toast.success(
            formatMessage(dictionary.watchlist.updated, {
              name: targetWorkspace.name,
            })
          )
          onOpenChange(false)
          router.refresh()
        } catch (error: unknown) {
          const message = getErrorMessage(error, dictionary.watchlist.saveError)
          setSaveError(message)
          toast.error(message)
        } finally {
          saveStarted = false
        }
      })
    }

    if (removeAssetIds.length > 0) {
      const request = new CustomEvent<WorkspaceWatchlistAssetRemovalRequest>(
        WORKSPACE_WATCHLIST_ASSET_REMOVAL_REQUESTED_EVENT,
        {
          cancelable: true,
          detail: {
            workspaceId: targetWorkspace.id,
            assetIds: removeAssetIds,
            proceed,
          },
        }
      )
      window.dispatchEvent(request)
      if (request.defaultPrevented) return
    }

    proceed()
  }

  const isMissingWorkspace = open && !targetWorkspace
  const isBlockedByPermissions = !!targetWorkspace && !canReadWorkspaceWatchlist
  const canEdit = canCreateWatchlist || canDeleteWatchlist
  const canShowEditorBody = !!targetWorkspace && canReadWorkspaceWatchlist
  const initialIds = new Set(initialAssets.map((asset) => asset.id))
  const selectedIds = new Set(selectedAssets.map((asset) => asset.id))
  const hasAdditions = selectedAssets.some((asset) => !initialIds.has(asset.id))
  const hasRemovals = initialAssets.some((asset) => !selectedIds.has(asset.id))
  const additionsCount = selectedAssets.filter(
    (asset) => !initialIds.has(asset.id)
  ).length
  const removalsCount = initialAssets.filter(
    (asset) => !selectedIds.has(asset.id)
  ).length
  const hasLoadedTarget =
    !!targetWorkspace && loadedWorkspaceId === targetWorkspace.id
  const currentWorkspaceMatchesTarget =
    !!targetWorkspace && workspace?.id === targetWorkspace.id
  const limit = watchlistLimit.limit
  const finalSelectionFitsQuota =
    limit === null ||
    selectedAssets.length <= limit ||
    (initialAssets.length > limit &&
      selectedAssets.length < initialAssets.length &&
      !hasAdditions)
  const canSave =
    isDirty &&
    hasLoadedTarget &&
    selectedAssets.length > 0 &&
    (!hasAdditions || (canCreateWatchlist && limit !== null)) &&
    (!hasRemovals || canDeleteWatchlist) &&
    finalSelectionFitsQuota &&
    additionsCount <= 100 &&
    removalsCount <= 100 &&
    !isPending

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(nextOpen, eventDetails) =>
          handleDialogOpenChange(nextOpen, eventDetails)
        }
      >
        <DialogContent
          showCloseButton={false}
          className="max-h-[calc(100svh-2rem)] w-[calc(100%-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-3 overflow-hidden p-0 sm:max-w-3xl"
        >
          <DialogHeader className="px-4 pt-4 sm:px-6">
            <DialogTitle>{dictionary.watchlist.title}</DialogTitle>
            <DialogDescription>
              {formatMessage(dictionary.watchlist.description, {
                name:
                  targetWorkspace?.name ?? dictionary.watchlist.noWorkspaceName,
              })}
            </DialogDescription>
          </DialogHeader>

          <div className="flex min-h-0 min-w-0 flex-col gap-3 overflow-y-auto px-4 sm:px-6">
            {isMissingWorkspace ? (
              <Empty className="min-h-64 border">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <FolderOpenIcon />
                  </EmptyMedia>
                  <EmptyTitle>
                    {dictionary.watchlist.noWorkspaceTitle}
                  </EmptyTitle>
                  <EmptyDescription>
                    {dictionary.watchlist.noWorkspaceDescription}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : null}

            {isBlockedByPermissions ? (
              <Empty className="min-h-64 border">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <ShieldAlertIcon />
                  </EmptyMedia>
                  <EmptyTitle>
                    {dictionary.watchlist.permissionTitle}
                  </EmptyTitle>
                  <EmptyDescription>
                    {dictionary.watchlist.permissionDescription}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : null}

            {canShowEditorBody ? (
              <>
                {!canEdit ? (
                  <p className="text-sm text-muted-foreground">
                    {dictionary.watchlist.viewOnly}
                  </p>
                ) : null}
                {canDeleteWatchlist && !canCreateWatchlist ? (
                  <p className="text-sm text-muted-foreground">
                    {dictionary.watchlist.addPermissionRequired}
                  </p>
                ) : null}
                {canCreateWatchlist && !canDeleteWatchlist ? (
                  <p className="text-sm text-muted-foreground">
                    {dictionary.watchlist.removePermissionRequired}
                  </p>
                ) : null}
                {canCreateWatchlist && limit === null ? (
                  <div
                    role={watchlistLimit.error ? "alert" : "status"}
                    className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm"
                  >
                    <span className="text-muted-foreground">
                      {watchlistLimit.error ??
                        dictionary.watchlist.loadingLimit}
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

                {loadError ? (
                  <div
                    role="alert"
                    className="rounded-lg border border-destructive/30 bg-destructive/5 p-4"
                  >
                    <div className="text-sm font-medium text-destructive">
                      {dictionary.watchlist.loadErrorTitle}
                    </div>
                    <div className="mt-1 text-sm text-muted-foreground">
                      {loadError}
                    </div>
                    <div className="mt-3">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={
                          isLoading ||
                          !currentWorkspaceMatchesTarget ||
                          loadedWorkspaceId === targetWorkspace?.id
                        }
                        onClick={() => void loadWorkspaceWatchlistState()}
                      >
                        {isLoading ? (
                          <Spinner data-icon="inline-start" />
                        ) : (
                          <RefreshCwIcon data-icon="inline-start" />
                        )}
                        {dictionary.common.retry}
                      </Button>
                    </div>
                  </div>
                ) : null}

                {isLoading ? (
                  <div
                    role="status"
                    aria-live="polite"
                    className="flex min-h-40 items-center justify-center rounded-lg border border-dashed"
                  >
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Spinner />
                      {dictionary.watchlist.loading}
                    </div>
                  </div>
                ) : hasLoadedTarget && !loadError ? (
                  <AssetSelectionGrid
                    selectedAssets={selectedAssets}
                    onSelectedAssetsChange={handleSelectedAssetsChange}
                    initialAssetIds={initialAssets.map((asset) => asset.id)}
                    initialCount={initialAssets.length}
                    limit={limit}
                    canReadCatalog={canReadAsset}
                    canAdd={canCreateWatchlist && limit !== null}
                    canRemove={canDeleteWatchlist}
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
                    {isDirty ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isPending || !canSave}
                        onClick={handleSave}
                      >
                        {dictionary.common.retry}
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </>
            ) : null}
          </div>

          <DialogFooter className="m-0 flex-row flex-wrap items-center justify-between bg-transparent px-4 py-2 sm:justify-between sm:px-6">
            <DialogClose
              render={
                <Button
                  type="button"
                  variant="outline"
                  className="h-auto min-h-11 max-w-full whitespace-normal sm:pointer-fine:min-h-8"
                  disabled={isPending}
                />
              }
            >
              {canShowEditorBody
                ? dictionary.common.cancel
                : dictionary.common.close}
            </DialogClose>
            {canShowEditorBody && canEdit ? (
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
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={discardOpen} onOpenChange={setDiscardOpen}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {dictionary.watchlist.discardTitle}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {dictionary.watchlist.discardDescription}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>
              {dictionary.watchlist.keepEditing}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={isPending}
              onClick={handleDiscardChanges}
            >
              {dictionary.watchlist.discardChanges}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
