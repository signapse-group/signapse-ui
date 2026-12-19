"use client"
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react"
import { usePreferences, preferenceStore } from "@/lib/consent"
const ThemeContext = createContext({
  theme: "system",
  resolvedTheme: "light",
  setTheme: (theme: string) => {
    void theme
  },
})
export const useTheme = () => useContext(ThemeContext)
export function PreferenceTheme({ children }: { children: ReactNode }) {
  const allowed = usePreferences()
  const [theme, choose] = useState("system")
  const [dark, setDark] = useState(false)
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)")
    const update = () => setDark(media.matches)
    update()
    media.addEventListener("change", update)
    return () => media.removeEventListener("change", update)
  }, [])
  useEffect(() => {
    if (!allowed) return
    function restore() {
      try {
        const v = preferenceStore("localStorage")?.getItem("theme")
        if (v === "light" || v === "dark" || v === "system") choose(v)
      } catch {
        /* optional storage */
      }
    }
    restore()
    window.addEventListener("storage", restore)
    return () => window.removeEventListener("storage", restore)
  }, [allowed])
  const resolvedTheme = theme === "system" ? (dark ? "dark" : "light") : theme
  useEffect(() => {
    document.documentElement.classList.toggle("dark", resolvedTheme === "dark")
    document.documentElement.classList.toggle(
      "light",
      resolvedTheme === "light"
    )
    document.documentElement.style.colorScheme = resolvedTheme
  }, [resolvedTheme])
  function setTheme(value: string) {
    choose(value)
    try {
      preferenceStore("localStorage")?.setItem("theme", value)
    } catch {
      /* in memory only */
    }
  }
  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}
