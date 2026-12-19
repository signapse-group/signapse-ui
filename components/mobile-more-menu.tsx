"use client"

import * as React from "react"
import { EllipsisIcon } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useTheme } from "@/components/preference-theme"

import { isAppLocale } from "@/app/lib/i18n/config"
import { useLocalization } from "@/app/lib/i18n/provider"
import { replacePathLocale } from "@/app/lib/i18n/routing"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { DropdownMenuContentInOverlay as DropdownMenuContent } from "@/components/ui/dropdown-menu-content-in-overlay"

export function MobileMoreMenu() {
  const pathname = usePathname()
  const router = useRouter()
  const searchParams = useSearchParams()
  const { locale, dictionary } = useLocalization()
  const { theme, setTheme } = useTheme()
  const [isPending, startTransition] = React.useTransition()

  function changeLocale(value: string) {
    if (!isAppLocale(value) || value === locale) return
    startTransition(() => {
      const path = replacePathLocale(pathname, value)
      const query = searchParams.toString()
      router.replace(query ? `${path}?${query}` : path)
    })
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            className="h-11 w-12"
            aria-label={dictionary.navigation.more}
            disabled={isPending}
          />
        }
      >
        <EllipsisIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-56 max-w-[calc(100vw-1rem)]"
        aria-label={dictionary.navigation.more}
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            {dictionary.locale.selectorShortLabel}
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup
            className="flex flex-col gap-1"
            value={locale}
            onValueChange={changeLocale}
          >
            <DropdownMenuRadioItem className="h-8 px-2.5" value="en">
              {dictionary.locale.english}
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem className="h-8 px-2.5" value="vi">
              {dictionary.locale.vietnameseName}
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>{dictionary.theme.appearance}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            className="flex flex-col gap-1"
            value={theme}
            onValueChange={setTheme}
          >
            <DropdownMenuRadioItem className="h-8 px-2.5" value="light">
              {dictionary.theme.light}
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem className="h-8 px-2.5" value="dark">
              {dictionary.theme.dark}
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem className="h-8 px-2.5" value="system">
              {dictionary.theme.system}
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
