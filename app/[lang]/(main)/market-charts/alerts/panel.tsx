"use client"
import { useEffect, useRef, type ReactNode } from "react"
import { Bell, History, Plus, X } from "lucide-react"
import type { AppLocale } from "@/app/lib/i18n/config"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { alertCopy } from "./copy"

export type PanelView = "alerts" | "history" | "form"
export function AlertPanel({
  view,
  lang,
  count,
  historyEnabled = true,
  hasDraft,
  disabled,
  onChange,
  onClose,
  onCreate,
  children,
}: {
  view: PanelView
  lang: AppLocale
  historyEnabled?: boolean
  count: number
  hasDraft: boolean
  disabled: boolean
  onChange: (tab: PanelView) => void
  onClose: () => void
  onCreate: () => void
  children: ReactNode
}) {
  const t = alertCopy(lang)
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    ref.current?.focus({ preventScroll: true })
  }, [view])
  useEffect(() => {
    const panel = ref.current,
      viewport = window.visualViewport
    if (!panel || !viewport || view !== "form") return
    function fit() {
      if (!panel || !viewport) return
      const mobile = window.matchMedia("(max-width: 767px)").matches
      panel.style.height = mobile ? viewport.height + "px" : ""
      panel.style.top = mobile ? viewport.offsetTop + "px" : ""
    }
    fit()
    viewport.addEventListener("resize", fit)
    viewport.addEventListener("scroll", fit)
    return () => {
      viewport.removeEventListener("resize", fit)
      viewport.removeEventListener("scroll", fit)
      panel.style.height = ""
      panel.style.top = ""
    }
  }, [view])
  return (
    <aside
      ref={ref}
      tabIndex={-1}
      id="chart-alerts"
      aria-label={t("title")}
      className={cn(
        "flex min-h-0 min-w-0 shrink-0 flex-col overflow-hidden border-l bg-card text-card-foreground outline-none md:relative md:h-full",
        view === "form"
          ? "z-30 max-md:fixed max-md:inset-0 max-md:h-dvh md:w-[clamp(340px,44.5vw,412px)]"
          : "max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-20 max-md:h-[66svh] max-md:rounded-t-xl max-md:border-t md:w-[min(360px,48vw)]"
      )}
    >
      {view !== "form" && (
        <>
          <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-1 px-3 py-2">
            <h2 className="mr-auto flex items-center gap-2 text-base font-semibold">
              <Bell className="size-4" />
              {t("title")}
            </h2>
            <Button
              size="default"
              disabled={disabled}
              onClick={hasDraft ? () => onChange("form") : onCreate}
            >
              {!hasDraft && <Plus />}
              {t(hasDraft ? "resume" : "create")}
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={t("close")}
              onClick={onClose}
            >
              <X />
            </Button>
          </header>
          <nav
            aria-label={t("title")}
            className="flex shrink-0 gap-3 border-b px-4"
          >
            {(["alerts", "history"] as const)
              .filter((tab) => historyEnabled || tab === "alerts")
              .map((tab) => (
                <button
                  key={tab}
                  type="button"
                  aria-current={view === tab ? "page" : undefined}
                  className="flex h-[42px] items-center gap-1.5 border-b-2 border-transparent px-1 text-sm text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:border-foreground aria-[current=page]:font-semibold aria-[current=page]:text-foreground"
                  onClick={() => onChange(tab)}
                >
                  {tab === "history" && <History className="size-4" />}
                  {t(tab)}
                  {tab === "alerts" && (
                    <span className="rounded-full bg-muted px-1.5 text-xs">
                      {count}
                    </span>
                  )}
                </button>
              ))}
          </nav>
        </>
      )}
      {children}
    </aside>
  )
}
