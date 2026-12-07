"use client"

import * as React from "react"
import {
  ArrowLeftRightIcon,
  BitcoinIcon,
  ChartLineIcon,
  ChartNoAxesColumnIncreasingIcon,
  CoinsIcon,
  LoaderCircleIcon,
  RotateCwIcon,
  SearchIcon,
  SearchXIcon,
  ShieldAlertIcon,
  TagIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react"

import { getAssets } from "@/app/api/assets/action"
import type { AssetListResponse } from "@/app/lib/assets/definitions"
import { useLocalization } from "@/app/lib/i18n/provider"
import { buildFilterQuery } from "@/app/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item"
import { Spinner } from "@/components/ui/spinner"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"

const ASSET_PAGE_SIZE = 20
const SEARCH_DEBOUNCE_MS = 250

type AssetGroupKey =
  "forex" | "fundsAndIndices" | "commodities" | "equities" | "crypto" | "other"

const ASSET_GROUPS: {
  key: AssetGroupKey
  label: AssetGroupKey
  icon: LucideIcon
}[] = [
  { key: "forex", label: "forex", icon: ArrowLeftRightIcon },
  {
    key: "fundsAndIndices",
    label: "fundsAndIndices",
    icon: ChartNoAxesColumnIncreasingIcon,
  },
  { key: "commodities", label: "commodities", icon: CoinsIcon },
  { key: "equities", label: "equities", icon: ChartLineIcon },
  { key: "crypto", label: "crypto", icon: BitcoinIcon },
  { key: "other", label: "other", icon: TagIcon },
]

interface AssetSelectionGridProps {
  selectedAssets: AssetListResponse[]
  onSelectedAssetsChange: (assets: AssetListResponse[]) => void
  initialAssetIds: number[]
  initialCount: number
  limit: number | null
  canReadCatalog: boolean
  canAdd: boolean
  canRemove: boolean
  disabled?: boolean
  compact?: boolean
  scrollAreaClassName?: string
}

function mergeUniqueAssets(
  currentAssets: AssetListResponse[],
  nextAssets: AssetListResponse[]
) {
  const assetsById = new Map(
    currentAssets.map((asset) => [asset.id, asset] as const)
  )

  nextAssets.forEach((asset) => {
    assetsById.set(asset.id, asset)
  })

  return Array.from(assetsById.values())
}

function getAssetGroupKey(type: string): AssetGroupKey {
  switch (type) {
    case "FX":
      return "forex"
    case "ETF":
    case "INDEX":
      return "fundsAndIndices"
    case "COMMODITY":
      return "commodities"
    case "EQUITY":
      return "equities"
    case "CRYPTO":
      return "crypto"
    default:
      return "other"
  }
}

export function AssetSelectionGrid({
  selectedAssets,
  onSelectedAssetsChange,
  initialAssetIds,
  initialCount,
  limit,
  canReadCatalog,
  canAdd,
  canRemove,
  disabled = false,
  compact = false,
  scrollAreaClassName,
}: AssetSelectionGridProps) {
  const { dictionary, formatMessage, formatNumber } = useLocalization()
  const inputId = "asset-selection-search-" + React.useId().replace(/:/g, "")
  const [searchTerm, setSearchTerm] = React.useState("")
  const [assets, setAssets] = React.useState<AssetListResponse[]>([])
  const [page, setPage] = React.useState(0)
  const [hasMore, setHasMore] = React.useState(false)
  const [isLoading, setIsLoading] = React.useState(canReadCatalog)
  const [isLoadingMore, setIsLoadingMore] = React.useState(false)
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [failedPage, setFailedPage] = React.useState<number | null>(null)
  const requestIdRef = React.useRef(0)
  const loadingMoreRef = React.useRef(false)
  const searchTimeoutRef = React.useRef<number | null>(null)
  const scrollAreaRef = React.useRef<HTMLDivElement>(null)
  const loadMoreRef = React.useRef<HTMLDivElement>(null)
  const assetLoadErrorFallback = dictionary.assets.loadError
  const initialIds = React.useMemo(
    () => new Set(initialAssetIds),
    [initialAssetIds]
  )

  const loadAssetsPage = React.useCallback(
    async (nextPage: number, query: string, append: boolean) => {
      if (!canReadCatalog || (append && loadingMoreRef.current)) return
      const requestId = ++requestIdRef.current
      setLoadError(null)
      setFailedPage(null)
      if (append) {
        loadingMoreRef.current = true
        setIsLoadingMore(true)
      } else {
        loadingMoreRef.current = false
        setIsLoading(true)
        setIsLoadingMore(false)
        setAssets([])
        setPage(0)
        setHasMore(false)
      }

      try {
        const response = await getAssets({
          filter: buildFilterQuery({
            "name[containsIgnoreCase],symbol[containsIgnoreCase]": query,
          }),
          page: nextPage,
          size: ASSET_PAGE_SIZE,
          sort: [{ field: "name", direction: "asc" }],
        })

        if (requestId !== requestIdRef.current) return

        setAssets((current) =>
          append
            ? mergeUniqueAssets(current, response.content)
            : mergeUniqueAssets([], response.content)
        )
        setPage(response.number)
        setHasMore(!response.last && response.number + 1 < response.totalPages)
      } catch (error: unknown) {
        if (requestId !== requestIdRef.current) return

        setLoadError(
          error instanceof Error ? error.message : assetLoadErrorFallback
        )
        setFailedPage(nextPage)
      } finally {
        if (requestId === requestIdRef.current) {
          setIsLoading(false)
          setIsLoadingMore(false)
          loadingMoreRef.current = false
        }
      }
    },
    [assetLoadErrorFallback, canReadCatalog]
  )

  React.useEffect(() => {
    if (!canReadCatalog) {
      requestIdRef.current += 1
      loadingMoreRef.current = false
      return
    }

    const timer = window.setTimeout(() => {
      void loadAssetsPage(0, "", false)
    })

    return () => {
      window.clearTimeout(timer)
      requestIdRef.current += 1
    }
  }, [canReadCatalog, loadAssetsPage])

  React.useEffect(
    () => () => {
      if (searchTimeoutRef.current) {
        window.clearTimeout(searchTimeoutRef.current)
      }
    },
    []
  )

  const loadMore = React.useCallback(() => {
    if (
      !hasMore ||
      isLoading ||
      isLoadingMore ||
      loadingMoreRef.current ||
      loadError
    ) {
      return
    }
    void loadAssetsPage(page + 1, searchTerm.trim(), true)
  }, [
    hasMore,
    isLoading,
    isLoadingMore,
    loadAssetsPage,
    loadError,
    page,
    searchTerm,
  ])

  React.useEffect(() => {
    const scrollArea = scrollAreaRef.current
    const sentinel = loadMoreRef.current
    if (
      !scrollArea ||
      !sentinel ||
      !hasMore ||
      isLoading ||
      isLoadingMore ||
      loadError ||
      typeof IntersectionObserver === "undefined"
    ) {
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMore()
      },
      { root: scrollArea, rootMargin: "120px" }
    )
    observer.observe(sentinel)

    return () => observer.disconnect()
  }, [hasMore, isLoading, isLoadingMore, loadError, loadMore])

  function handleSearchChange(value: string) {
    if (!canReadCatalog) return
    if (scrollAreaRef.current) scrollAreaRef.current.scrollTop = 0
    setSearchTerm(value)
    requestIdRef.current += 1
    loadingMoreRef.current = false
    if (searchTimeoutRef.current) {
      window.clearTimeout(searchTimeoutRef.current)
    }
    setAssets([])
    setPage(0)
    setHasMore(false)
    setLoadError(null)
    setFailedPage(null)
    setIsLoading(true)
    setIsLoadingMore(false)

    searchTimeoutRef.current = window.setTimeout(() => {
      searchTimeoutRef.current = null
      void loadAssetsPage(0, value.trim(), false)
    }, SEARCH_DEBOUNCE_MS)
  }

  function handleRetry() {
    if (failedPage === null || isLoading || isLoadingMore) return
    void loadAssetsPage(failedPage, searchTerm.trim(), failedPage > 0)
  }

  function toggleAsset(asset: AssetListResponse, checked: boolean) {
    const isSelected = selectedAssets.some(
      (selected) => selected.id === asset.id
    )
    const isInitiallySelected = initialIds.has(asset.id)

    if (checked && !isSelected && !disabled) {
      if (
        !isInitiallySelected &&
        (!canAdd || (limit !== null && selectedAssets.length >= limit))
      ) {
        return
      }
      onSelectedAssetsChange([...selectedAssets, asset])
    } else if (
      !checked &&
      isSelected &&
      (!isInitiallySelected || canRemove) &&
      !disabled
    ) {
      onSelectedAssetsChange(
        selectedAssets.filter((selected) => selected.id !== asset.id)
      )
    }
  }

  const groupedAssets = React.useMemo(() => {
    const groups = new Map<AssetGroupKey, AssetListResponse[]>()
    assets.forEach((asset) => {
      const key = getAssetGroupKey(asset.type)
      groups.set(key, [...(groups.get(key) ?? []), asset])
    })

    return ASSET_GROUPS.flatMap((group) => {
      const groupAssets = groups.get(group.key)
      return groupAssets?.length ? [{ ...group, assets: groupAssets }] : []
    })
  }, [assets])

  const selectedIds = new Set(selectedAssets.map((asset) => asset.id))
  const isFull = limit !== null && selectedAssets.length >= limit
  const canToggleAsset = (assetId: number, selected: boolean) => {
    const isInitiallySelected = initialIds.has(assetId)
    if (selected) return !isInitiallySelected || canRemove
    return isInitiallySelected || (canAdd && !isFull)
  }
  const isOverLimit = limit !== null && initialCount > limit
  const isReducedOverLimit =
    isOverLimit &&
    selectedAssets.length < initialCount &&
    selectedAssets.length > limit
  const isCatalogBusy = canReadCatalog && (isLoading || isLoadingMore)
  const isInitialLoadError =
    loadError !== null && (failedPage === null || failedPage === 0)
  const emptySelectionNotice = selectedAssets.length === 0 && (
    <p className={cn("text-sm text-muted-foreground", compact && "min-w-0 flex-1")}>
      {dictionary.watchlist.emptySelectionNotice}
    </p>
  )

  return (
    <div className="flex min-h-0 min-w-0 flex-col gap-3">
      <div
        className={cn("flex shrink-0 flex-col gap-2", compact && "gap-0")}
      >
        <label
          htmlFor={inputId}
          className={cn("text-sm font-medium", compact && "sr-only")}
        >
          {dictionary.assets.searchLabel}
        </label>
        <InputGroup>
          <InputGroupAddon>
            {isCatalogBusy && !compact ? (
              <Spinner aria-hidden="true" />
            ) : (
              <SearchIcon aria-hidden="true" />
            )}
          </InputGroupAddon>
          <InputGroupInput
            id={inputId}
            type="search"
            value={searchTerm}
            placeholder={dictionary.assets.searchPlaceholder}
            aria-describedby={inputId + "-description"}
            disabled={disabled || !canReadCatalog}
            onChange={(event) => handleSearchChange(event.target.value)}
          />
        </InputGroup>
        <p
          id={inputId + "-description"}
          className={cn(
            "text-sm text-muted-foreground",
            compact && "sr-only"
          )}
        >
          {dictionary.watchlist.helper}
        </p>
      </div>

      <ScrollArea
        className={cn(
          "flex max-h-[min(55vh,32rem)] min-h-44 min-w-0 flex-col rounded-lg border",
          compact && "border-0",
          scrollAreaClassName
        )}
        viewportProps={{
          ref: scrollAreaRef,
          role: "region",
          "aria-label": dictionary.assets.resultsLabel,
          "aria-busy": isCatalogBusy,
          tabIndex: 0,
          className: cn(
            "min-h-0 p-3 pr-4 focus-visible:ring-2 focus-visible:ring-ring",
            compact &&
              "scroll-py-4 px-0 py-1 pr-3 [--scroll-fade-size:1rem] data-has-overflow-y:supports-[animation-timeline:scroll()]:scroll-fade"
          ),
        }}
      >
        {!canReadCatalog ? (
          <Empty className="min-h-36">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ShieldAlertIcon />
              </EmptyMedia>
              <EmptyTitle>
                {dictionary.assets.catalogReadDeniedTitle}
              </EmptyTitle>
              <EmptyDescription>
                {dictionary.assets.catalogReadDeniedDescription}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : isInitialLoadError ? (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm"
          >
            <span className="text-destructive">{loadError}</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="self-start"
              disabled={disabled || isLoading || isLoadingMore}
              onClick={handleRetry}
            >
              <RotateCwIcon data-icon="inline-start" />
              {dictionary.assets.retrySearch}
            </Button>
          </div>
        ) : isCatalogBusy && assets.length === 0 ? (
          <div
            role="status"
            aria-live="polite"
            className="flex min-h-36 items-center justify-center gap-2 text-sm text-muted-foreground"
          >
            <Spinner aria-hidden="true" />
            {dictionary.assets.searchLoading}
          </div>
        ) : assets.length === 0 ? (
          <Empty className="min-h-36">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <SearchXIcon />
              </EmptyMedia>
              <EmptyTitle>{dictionary.assets.emptySearchTitle}</EmptyTitle>
              <EmptyDescription>
                {dictionary.assets.emptySearchDescription}
              </EmptyDescription>
            </EmptyHeader>
            {searchTerm.trim() ? (
              <Button
                type="button"
                variant="outline"
                disabled={disabled}
                onClick={() => handleSearchChange("")}
              >
                {dictionary.assets.clearSearch}
              </Button>
            ) : null}
          </Empty>
        ) : (
          <div className="flex flex-col gap-4">
            {loadError && failedPage !== null && failedPage > 0 ? (
              <div
                role="alert"
                className="flex flex-col gap-3 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm"
              >
                <span className="text-destructive">
                  {dictionary.assets.loadMoreError}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="self-start"
                  disabled={disabled || isLoading || isLoadingMore}
                  onClick={handleRetry}
                >
                  <RotateCwIcon data-icon="inline-start" />
                  {dictionary.assets.retrySearch}
                </Button>
              </div>
            ) : null}
            {groupedAssets.map(({ key, label, icon: Icon, assets: group }) => (
              <section
                key={key}
                aria-labelledby={inputId + "-group-" + key}
                className="flex flex-col gap-2"
              >
                <h3
                  id={inputId + "-group-" + key}
                  className="text-sm font-medium"
                >
                  {dictionary.assets.groups[label]}
                </h3>
                <ItemGroup className="grid grid-cols-2 gap-2 md:grid-cols-3">
                  {group.map((asset) => {
                    const selected = selectedIds.has(asset.id)
                    const canToggle = canToggleAsset(asset.id, selected)

                    return (
                      <Item
                        key={asset.id}
                        role="listitem"
                        variant="outline"
                        size="sm"
                        className={cn(
                          "min-w-0 cursor-pointer flex-col items-stretch gap-2 p-3",
                          compact && "gap-1.5 p-2",
                          selected && "bg-muted/50",
                          selected && !compact && "border-primary",
                          (!canToggle || disabled) && "cursor-not-allowed"
                        )}
                        onClick={(event) => {
                          const target = event.target
                          if (
                            target instanceof Element &&
                            target.closest('[data-slot="checkbox"]')
                          ) {
                            return
                          }
                          toggleAsset(asset, !selected)
                        }}
                      >
                        <div className="flex w-full items-start justify-between gap-2">
                          <ItemMedia variant="icon">
                            <Icon
                              aria-hidden="true"
                              className="text-muted-foreground"
                            />
                          </ItemMedia>
                          <Checkbox
                            checked={selected}
                            disabled={disabled || !canToggle}
                            aria-label={formatMessage(
                              dictionary.assets.selectAsset,
                              { symbol: asset.symbol }
                            )}
                            onCheckedChange={(checked) =>
                              toggleAsset(asset, checked === true)
                            }
                            className="size-5 after:-inset-x-3 after:-inset-y-2"
                          />
                        </div>
                        <ItemContent className="min-w-0">
                          <ItemTitle className="w-full truncate">
                            {asset.symbol}
                          </ItemTitle>
                          <ItemDescription className="line-clamp-2 break-words">
                            {asset.name}
                          </ItemDescription>
                        </ItemContent>
                      </Item>
                    )
                  })}
                </ItemGroup>
              </section>
            ))}

            {isLoadingMore ? (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center justify-center gap-2 py-2 text-sm text-muted-foreground"
              >
                <LoaderCircleIcon
                  className="animate-spin"
                  data-icon="inline-start"
                />
                {dictionary.assets.loadingMore}
              </div>
            ) : null}
            {hasMore && !loadError ? (
              <>
                <div ref={loadMoreRef} aria-hidden="true" className="h-1" />
                {!compact && (
                  <Button
                    type="button"
                    variant="outline"
                    className="self-center"
                    disabled={disabled || isLoadingMore}
                    onClick={loadMore}
                  >
                    {isLoadingMore ? <Spinner data-icon="inline-start" /> : null}
                    {dictionary.assets.loadMore}
                  </Button>
                )}
              </>
            ) : null}
          </div>
        )}
      </ScrollArea>

      <div
        className={cn("flex min-w-0 shrink-0 flex-col gap-2", compact && "gap-1")}
      >
        <div
          className={cn(
            "flex min-w-0 flex-col gap-2",
            compact && "flex-row flex-wrap items-center gap-x-3 gap-y-1"
          )}
        >
          <p
            role="status"
            aria-live="polite"
            className={cn(
              "text-sm text-muted-foreground",
              compact && emptySelectionNotice && "self-start"
            )}
          >
            {limit === null
              ? formatMessage(dictionary.watchlist.selectedCount, {
                  count: formatNumber(selectedAssets.length),
                })
              : formatMessage(dictionary.watchlist.selectedQuota, {
                  count: formatNumber(selectedAssets.length),
                  limit: formatNumber(limit),
                })}
          </p>
          {compact && emptySelectionNotice}
          {selectedAssets.length > 0 ? (
            <div className="flex max-h-24 flex-wrap gap-2 overflow-y-auto">
              {selectedAssets.map((asset) => (
                <Badge key={asset.id} variant="secondary" className="gap-1">
                  {asset.symbol}
                  {canToggleAsset(asset.id, true) ? (
                    <button
                      type="button"
                      aria-label={formatMessage(
                        dictionary.assets.removeSelected,
                        { symbol: asset.symbol }
                      )}
                      disabled={disabled}
                      className="inline-flex size-6 items-center justify-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={() => toggleAsset(asset, false)}
                    >
                      <XIcon className="size-3" aria-hidden="true" />
                    </button>
                  ) : null}
                </Badge>
              ))}
            </div>
          ) : null}
        </div>
        {isReducedOverLimit ? (
          <p className="text-sm text-muted-foreground">
            {formatMessage(dictionary.watchlist.reducedOverLimit, {
              initialCount: formatNumber(initialCount),
              count: formatNumber(selectedAssets.length),
              limit: formatNumber(limit),
            })}
          </p>
        ) : isOverLimit && selectedAssets.length >= initialCount ? (
          <p className="text-sm text-muted-foreground">
            {formatMessage(dictionary.watchlist.overLimitNotice, {
              limit: formatNumber(limit),
            })}
          </p>
        ) : isFull && !compact ? (
          <p className="text-sm text-muted-foreground">
            {formatMessage(dictionary.watchlist.atLimitNotice, {
              limit: formatNumber(limit),
            })}
          </p>
        ) : null}
        {!compact && emptySelectionNotice}
      </div>
    </div>
  )
}
