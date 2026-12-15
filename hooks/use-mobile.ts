import * as React from "react"

const DESKTOP_MEDIA_QUERY = "(min-width: 768px)"

function subscribeToMobileChange(onStoreChange: () => void) {
  const mediaQuery = window.matchMedia(DESKTOP_MEDIA_QUERY)
  mediaQuery.addEventListener("change", onStoreChange)
  return () => mediaQuery.removeEventListener("change", onStoreChange)
}

function getMobileSnapshot() {
  return !window.matchMedia(DESKTOP_MEDIA_QUERY).matches
}

export function useIsMobile() {
  return React.useSyncExternalStore(
    subscribeToMobileChange,
    getMobileSnapshot,
    () => false
  )
}
