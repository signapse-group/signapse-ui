"use client"

import { Search } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useEffect, useState, useTransition } from "react"

import { useLocalization } from "@/app/lib/i18n/provider"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Spinner } from "@/components/ui/spinner"

const SEARCH_PARAM_KEY = "q"
const SEARCH_INPUT_ID = "user-search"

export function UserSearch() {
  const searchParams = useSearchParams()
  const pathname = usePathname()
  const { push } = useRouter()
  const { dictionary } = useLocalization()
  const [isPending, startTransition] = useTransition()
  const query = searchParams.toString()
  const currentSearch = searchParams.get(SEARCH_PARAM_KEY) || ""
  const [search, setSearch] = useState(currentSearch)

  useEffect(() => {
    const restoreFromHistory = () => {
      setSearch(
        new URLSearchParams(window.location.search).get(SEARCH_PARAM_KEY) || ""
      )
    }
    window.addEventListener("popstate", restoreFromHistory)
    return () => window.removeEventListener("popstate", restoreFromHistory)
  }, [])

  useEffect(() => {
    const trimmedSearch = search.trim()
    if (trimmedSearch === currentSearch) return

    const timeout = window.setTimeout(() => {
      const next = new URLSearchParams(query)
      if (trimmedSearch) next.set(SEARCH_PARAM_KEY, trimmedSearch)
      else next.delete(SEARCH_PARAM_KEY)
      next.set("page", "1")

      startTransition(() => {
        push(`${pathname}?${next}`)
      })
    }, 300)

    return () => window.clearTimeout(timeout)
  }, [currentSearch, pathname, push, query, search, startTransition])

  return (
    <div className="w-full sm:w-80 lg:w-96">
      <label htmlFor={SEARCH_INPUT_ID} className="sr-only">
        {dictionary.users.searchLabel}
      </label>
      <InputGroup>
        <InputGroupAddon>
          {isPending ? (
            <Spinner aria-label={dictionary.users.searchPending} />
          ) : (
            <Search aria-hidden="true" />
          )}
        </InputGroupAddon>
        <InputGroupInput
          value={search}
          id={SEARCH_INPUT_ID}
          type="search"
          placeholder={dictionary.users.searchPlaceholder}
          onChange={(event) => setSearch(event.currentTarget.value)}
        />
      </InputGroup>
    </div>
  )
}
