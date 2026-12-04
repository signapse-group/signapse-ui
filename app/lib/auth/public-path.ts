import { isAppLocale } from "@/app/lib/i18n/config"

export function isPublicAuthPathname(pathname: string): boolean {
  if (pathname === "/api/build-revision") return true
  const segments = pathname.split("/").filter(Boolean)

  return (
    isAppLocale(segments[0]) &&
    (segments[1] === "sign-in" || segments[1] === "sign-up")
  )
}
