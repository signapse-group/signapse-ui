import { useEffect, useState } from "react"
import type { AppLocale } from "@/app/lib/i18n/config"

export function BoundaryTime({ at, lang }: { at?: string; lang: AppLocale }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!at) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [at])
  if (!at) return null
  const seconds = Math.ceil((Date.parse(at) - now) / 1000)
  if (!(seconds > 0)) return null
  const countdown = [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
    .map((n) => String(n).padStart(2, "0"))
    .join(":")
  return (
    <time dateTime={at} className="tabular-nums">
      {" "}
      · {lang === "vi" ? "Mốc tiếp theo sau" : "Next boundary in"} {countdown}
    </time>
  )
}
