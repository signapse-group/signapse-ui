"use client"

import * as React from "react"
import { SearchIcon, SearchXIcon, ShieldAlertIcon } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useDebouncedCallback } from "use-debounce"
import { useTransition } from "react"

import type { AssetListResponse } from "@/app/lib/assets/definitions"
import type { Page } from "@/app/lib/definitions"
import { useLocalization } from "@/app/lib/i18n/provider"
import { LocalizedLink as Link } from "@/components/localized-link"
import { Button, buttonVariants } from "@/components/ui/button"
import { AssetCategoryBadge } from "@/components/asset-category-badge"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@/components/ui/item"
import { Spinner } from "@/components/ui/spinner"

const SEARCH_PARAM = "assetCatalogQuery"
const SEARCH_INPUT_ID = "asset-catalog-search"

type ResultStatus =
  "results" | "empty" | "authentication-required" | "denied" | "error"

interface LookupResult {
  query: string
  assets: AssetListResponse[]
  status: ResultStatus
  moreAvailable: boolean
}

export function AssetCatalogLookup({
  canReadAsset,
}: {
  canReadAsset: boolean
}) {
  const { dictionary, formatMessage, formatNumber } = useLocalization()
  const searchParams = useSearchParams()
  const pathname = usePathname()
  const router = useRouter()
  const [, startTransition] = useTransition()
  const currentSearch = searchParams.get(SEARCH_PARAM) ?? ""
  const [result, setResult] = React.useState<LookupResult | null>(null)
  const resultRef = React.useRef<LookupResult | null>(null)
  const inputValueRef = React.useRef(currentSearch)
  const inputRef = React.useRef<HTMLInputElement>(null)
  const requestIdRef = React.useRef(0)
  const [pendingQuery, setPendingQuery] = React.useState<string | null>(null)
  const [retryingQuery, setRetryingQuery] = React.useState<string | null>(null)

  const loadAssets = React.useCallback(
    async (query: string, requestId: number) => {
      try {
        const params = new URLSearchParams({ query })
        const response = await fetch(`/api/assets?${params.toString()}`, {
          cache: "no-store",
        })

        if (requestId !== requestIdRef.current) return

        if (!response.ok) {
          const nextResult: LookupResult = {
            query,
            assets: [],
            status:
              response.status === 401
                ? "authentication-required"
                : response.status === 403
                  ? "denied"
                  : "error",
            moreAvailable: false,
          }
          resultRef.current = nextResult
          setResult(nextResult)
          return
        }

        const page: Page<AssetListResponse> = await response.json()
        if (requestId !== requestIdRef.current) return

        const nextResult: LookupResult = {
          query,
          assets: page.content,
          status: page.content.length > 0 ? "results" : "empty",
          moreAvailable: !page.last,
        }
        resultRef.current = nextResult
        setResult(nextResult)
      } catch {
        if (requestId !== requestIdRef.current) return

        const nextResult: LookupResult = {
          query,
          assets: [],
          status: "error",
          moreAvailable: false,
        }
        resultRef.current = nextResult
        setResult(nextResult)
      } finally {
        if (requestId === requestIdRef.current) setRetryingQuery(null)
      }
    },
    []
  )

  React.useEffect(() => {
    inputValueRef.current = currentSearch
    if (inputRef.current && inputRef.current.value !== currentSearch) {
      inputRef.current.value = currentSearch
    }
    const query = currentSearch.trim()
    const requestId = ++requestIdRef.current

    if (!canReadAsset || !query) return

    void loadAssets(query, requestId)
  }, [canReadAsset, currentSearch, loadAssets])

  React.useEffect(
    () => () => {
      requestIdRef.current += 1
    },
    []
  )

  const updateSearch = useDebouncedCallback((term: string) => {
    const trimmedTerm = term.trim()
    const params = new URLSearchParams(searchParams.toString())

    if (trimmedTerm) {
      params.set(SEARCH_PARAM, trimmedTerm)
    } else {
      params.delete(SEARCH_PARAM)
    }

    const nextQuery = params.toString()
    if (nextQuery === searchParams.toString()) {
      setPendingQuery(null)
      if (trimmedTerm && resultRef.current?.query !== trimmedTerm) {
        const requestId = ++requestIdRef.current
        void loadAssets(trimmedTerm, requestId)
      }
      return
    }

    startTransition(() => {
      setPendingQuery(null)
      router.replace(nextQuery ? `${pathname}?${nextQuery}` : pathname, {
        scroll: false,
      })
    })
  }, 300)

  function handleSearchChange(value: string) {
    const trimmedValue = value.trim()
    if (trimmedValue !== inputValueRef.current.trim()) {
      requestIdRef.current += 1
      resultRef.current = null
      setResult(null)
      setRetryingQuery(null)
    }

    inputValueRef.current = value
    setPendingQuery(trimmedValue === currentSearch.trim() ? null : trimmedValue)
    updateSearch(value)
  }

  function retrySearch() {
    const query = currentSearch.trim()
    if (!query || !canReadAsset) return

    const requestId = ++requestIdRef.current
    setRetryingQuery(query)
    void loadAssets(query, requestId)
  }

  const copy = dictionary.assets.catalogLookup
  const query = currentSearch.trim()
  const currentResult = result?.query === query ? result : null
  const lookupState = !canReadAsset
    ? "denied"
    : pendingQuery !== null
      ? pendingQuery
        ? "loading"
        : "idle"
      : !query
        ? "idle"
        : retryingQuery === query
          ? "loading"
          : (currentResult?.status ?? "loading")

  return (
    <Card size="sm" className="min-w-0">
      <CardHeader>
        <CardTitle>
          <h2 className="text-xl font-semibold tracking-tight">{copy.title}</h2>
        </CardTitle>
        <CardDescription>{copy.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {canReadAsset ? (
          <>
            <div className="flex flex-col gap-2">
              <label htmlFor={SEARCH_INPUT_ID} className="text-sm font-medium">
                {copy.searchLabel}
              </label>
              <InputGroup>
                <InputGroupAddon>
                  {lookupState === "loading" ? (
                    <Spinner aria-hidden="true" />
                  ) : (
                    <SearchIcon aria-hidden="true" />
                  )}
                </InputGroupAddon>
                <InputGroupInput
                  ref={inputRef}
                  id={SEARCH_INPUT_ID}
                  type="search"
                  autoComplete="off"
                  defaultValue={currentSearch}
                  placeholder={copy.placeholder}
                  aria-describedby={`${SEARCH_INPUT_ID}-description`}
                  onChange={(event) => handleSearchChange(event.target.value)}
                />
              </InputGroup>
              <p
                id={`${SEARCH_INPUT_ID}-description`}
                className="text-sm text-muted-foreground"
              >
                {copy.idle}
              </p>
            </div>

            {lookupState === "loading" ? (
              <p
                role="status"
                aria-live="polite"
                className="flex items-center gap-2 text-sm text-muted-foreground"
              >
                <Spinner aria-hidden="true" />
                {copy.loading}
              </p>
            ) : null}

            {lookupState === "empty" ? (
              <Empty
                role="status"
                aria-live="polite"
                className="min-h-32 border"
              >
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <SearchXIcon aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle>{copy.noMatch}</EmptyTitle>
                  <EmptyDescription>{copy.noMatchDescription}</EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : null}

            {lookupState === "results" && currentResult ? (
              <p
                role="status"
                aria-live="polite"
                className="text-sm text-muted-foreground"
              >
                {formatMessage(copy.resultsFound, {
                  count: formatNumber(currentResult.assets.length),
                })}
              </p>
            ) : null}

            {lookupState === "denied" ? (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-lg border p-4"
              >
                <ShieldAlertIcon
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                />
                <div className="min-w-0 space-y-1">
                  <h3 className="text-sm font-medium">{copy.deniedTitle}</h3>
                  <p className="text-sm text-muted-foreground">
                    {copy.deniedDescription}
                  </p>
                </div>
              </div>
            ) : null}

            {lookupState === "authentication-required" ? (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-lg border p-4"
              >
                <ShieldAlertIcon
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                />
                <div className="min-w-0 space-y-2">
                  <div className="space-y-1">
                    <h3 className="text-sm font-medium">
                      {copy.authenticationRequiredTitle}
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      {copy.authenticationRequiredDescription}
                    </p>
                  </div>
                  <Link
                    href="/sign-in"
                    className={buttonVariants({
                      size: "sm",
                      variant: "outline",
                    })}
                  >
                    {copy.signIn}
                  </Link>
                </div>
              </div>
            ) : null}

            {lookupState === "error" ? (
              <div
                role="alert"
                className="flex flex-col gap-3 rounded-lg border border-destructive/40 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <h3 className="text-sm font-medium text-destructive">
                    {copy.errorTitle}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {copy.errorDescription}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={retrySearch}
                >
                  {copy.retry}
                </Button>
              </div>
            ) : null}

            {lookupState === "results" && currentResult?.assets.length ? (
              <ItemGroup
                role="list"
                aria-label={copy.resultsLabel}
                className="grid min-w-0 gap-2"
              >
                {currentResult.assets.map((asset) => (
                  <Item
                    key={asset.id}
                    role="listitem"
                    size="sm"
                    variant="outline"
                  >
                    <ItemContent className="min-w-0">
                      <ItemTitle className="break-words">
                        {asset.name}
                      </ItemTitle>
                      <ItemDescription>
                        <bdi className="font-mono">{asset.symbol}</bdi>
                      </ItemDescription>
                    </ItemContent>
                    <ItemActions className="basis-full flex-wrap justify-start gap-2 sm:basis-auto sm:justify-end">
                      <span className="text-xs text-muted-foreground">
                        {copy.typeLabel}:
                      </span>
                      <AssetCategoryBadge type={asset.type}>
                        {asset.type}
                      </AssetCategoryBadge>
                      <span className="text-xs text-muted-foreground">
                        {copy.idLabel}:{" "}
                        <bdi className="font-mono">{asset.id}</bdi>
                      </span>
                    </ItemActions>
                  </Item>
                ))}
              </ItemGroup>
            ) : null}

            {lookupState === "results" && currentResult?.moreAvailable ? (
              <p
                role="status"
                aria-live="polite"
                className="text-sm text-muted-foreground"
              >
                {copy.refineSearch}
              </p>
            ) : null}
          </>
        ) : (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-lg border p-4"
          >
            <ShieldAlertIcon
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-muted-foreground"
            />
            <div className="min-w-0 space-y-1">
              <h3 className="text-sm font-medium">{copy.deniedTitle}</h3>
              <p className="text-sm text-muted-foreground">
                {copy.deniedDescription}
              </p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
