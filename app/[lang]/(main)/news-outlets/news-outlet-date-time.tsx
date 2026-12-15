"use client"

import { useLocalization } from "@/app/lib/i18n/provider"

const dateTimeOptions: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
}

export function NewsOutletDateTime({
  value,
}: {
  value: string | null | undefined
}) {
  const { dictionary, formatDateTime } = useLocalization()

  return (
    <time dateTime={value ?? undefined}>
      {formatDateTime(value, dateTimeOptions, dictionary.common.notAvailable)}
    </time>
  )
}
