"use client"
import { createContext, useContext } from "react"

export const CookieSettingsContext = createContext<
  ((trigger: HTMLElement | null) => void) | null
>(null)
export function useCookieSettings() {
  return useContext(CookieSettingsContext)
}
