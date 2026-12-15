"use client"

import * as React from "react"
import { LanguagesIcon } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

import {
  APP_LOCALE_SHORT_LABELS,
  AppLocale,
  isAppLocale,
  SUPPORTED_APP_LOCALES,
} from "@/app/lib/i18n/config"
import { useLocalization } from "@/app/lib/i18n/provider"
import { replacePathLocale } from "@/app/lib/i18n/routing"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { DropdownMenuContentInOverlay as DropdownMenuContent } from "@/components/ui/dropdown-menu-content-in-overlay"

const LANGUAGE_SELECTOR_TRIGGER_ID = "language-selector-trigger"

export function LanguageSelector({
  disabled = false,
}: {
  disabled?: boolean
}) {
  const pathname = usePathname()
  const router = useRouter()
  const searchParams = useSearchParams()
  const [isPending, startTransition] = React.useTransition()
  const { locale, dictionary } = useLocalization()
  const localeLabels: Record<AppLocale, string> = {
    en: dictionary.locale.english,
    vi: dictionary.locale.vietnamese,
  }

  function handleLocaleChange(value: string) {
    if (disabled || !isAppLocale(value) || value === locale) {
      return
    }

    startTransition(() => {
      const nextPathname = replacePathLocale(pathname, value)
      const queryString = searchParams.toString()
      router.replace(
        queryString ? `${nextPathname}?${queryString}` : nextPathname
      )
    })
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            disabled={disabled || isPending}
            aria-label={dictionary.locale.selectorLabel}
          />
        }
        id={LANGUAGE_SELECTOR_TRIGGER_ID}
      >
        <LanguagesIcon data-icon="inline-start" />
        {APP_LOCALE_SHORT_LABELS[locale]}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        aria-labelledby={LANGUAGE_SELECTOR_TRIGGER_ID}
        className="min-w-40"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            {dictionary.locale.currentLanguage}
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={locale}
            onValueChange={handleLocaleChange}
          >
            {SUPPORTED_APP_LOCALES.map((appLocale: AppLocale) => (
              <DropdownMenuRadioItem
                key={appLocale}
                value={appLocale}
                disabled={disabled || isPending}
              >
                {localeLabels[appLocale]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
