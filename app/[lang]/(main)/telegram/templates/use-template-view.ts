import { useEffect, useRef, useState } from "react"

export type TemplateStatus = "draft" | "changed" | "applied"
type View = {
  tab: "mine" | "starters"
  status: TemplateStatus | "all"
  language: string
  q: string
}

function readView(search = ""): View {
  const params = new URLSearchParams(search)
  const status = params.get("status")
  const language = params.get("language")?.trim().toLowerCase()
  return {
    tab: params.get("tab") === "starters" ? "starters" : "mine",
    status:
      status === "draft" || status === "changed" || status === "applied"
        ? status
        : "all",
    language: language
      ? "lang:" + language
      : params.get("unset") === "1"
        ? "unset"
        : "all",
    q: params.get("q")?.trim() ?? "",
  }
}

// The list is a complete, unpaged account snapshot. Changing its view does not
// require a new request or put draft content in browser history.
export function useTemplateView(search?: string) {
  const [view, setView] = useState(() => readView(search))
  const [input, setInput] = useState(view.q)
  const timer = useRef<number | undefined>(undefined)
  const bound = search !== undefined

  useEffect(() => {
    function restore() {
      window.clearTimeout(timer.current)
      const next = readView(window.location.search)
      setView(next)
      setInput(next.q)
    }
    if (bound) window.addEventListener("popstate", restore)
    return () => {
      window.clearTimeout(timer.current)
      window.removeEventListener("popstate", restore)
    }
  }, [bound])

  function change(patch: Partial<View>) {
    window.clearTimeout(timer.current)
    const next = { ...view, q: input.trim(), ...patch }
    setView(next)
    if (!bound) return
    const url = new URL(window.location.href)
    const params = url.searchParams
    for (const key of ["page", "q", "language", "unset", "status", "tab"])
      params.delete(key)
    if (next.q) params.set("q", next.q)
    if (next.status !== "all") params.set("status", next.status)
    if (next.language === "unset") params.set("unset", "1")
    if (next.language.startsWith("lang:"))
      params.set("language", next.language.slice(5))
    if (next.tab === "starters") params.set("tab", next.tab)
    if (url.href !== window.location.href)
      window.history.pushState(null, "", url)
  }

  function searchFor(value: string) {
    setInput(value)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => change({ q: value.trim() }), 300)
  }
  function clear() {
    setInput("")
    change({ q: "", language: "all", status: "all" })
  }
  return { view, input, searchFor, change, clear }
}
