"use client"

import { Search } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useTransition } from "react"
import { useDebouncedCallback } from "use-debounce"

import { useLocalization } from "@/app/lib/i18n/provider"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Spinner } from "@/components/ui/spinner"

const SEARCH_PARAM_KEY = "q"
const SEARCH_INPUT_ID = "economic-calendar-search"

export function EconomicCalendarSearch() {
  const searchParams = useSearchParams()
  const pathname = usePathname()
  const { replace } = useRouter()
  const { dictionary } = useLocalization()
  const [isPending, startTransition] = useTransition()
  const currentSearch = searchParams.get(SEARCH_PARAM_KEY)?.toString() || ""

  const handleSearch = useDebouncedCallback((term: string) => {
    const trimmedTerm = term.trim()
    const params = new URLSearchParams(searchParams)
    params.delete("page")
    params.delete("size")
    params.delete("week")

    if (trimmedTerm) {
      params.set(SEARCH_PARAM_KEY, trimmedTerm)
    } else {
      params.delete(SEARCH_PARAM_KEY)
    }

    const query = params.toString()

    startTransition(() => {
      replace(query ? `${pathname}?${query}` : pathname)
    })
  }, 300)

  return (
    <div className="w-full min-w-0 min-[1024px]:max-w-96">
      <label htmlFor={SEARCH_INPUT_ID} className="sr-only">
        {dictionary.economicCalendar.searchLabel}
      </label>
      <InputGroup className="max-md:min-h-11">
        <InputGroupAddon>
          {isPending ? (
            <Spinner aria-label={dictionary.economicCalendar.searchPending} />
          ) : (
            <Search aria-hidden="true" />
          )}
        </InputGroupAddon>
        <InputGroupInput
          key={currentSearch}
          defaultValue={currentSearch}
          id={SEARCH_INPUT_ID}
          type="search"
          placeholder={dictionary.economicCalendar.searchPlaceholder}
          onChange={(event) => {
            handleSearch(event.target.value)
          }}
        />
      </InputGroup>
    </div>
  )
}
