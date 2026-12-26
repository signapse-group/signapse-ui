"use client"
import { useEffect, useRef, useState } from "react"
import { XIcon } from "lucide-react"
import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
import { CookieSettingsContext } from "@/components/cookie-settings-context"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogContent,
  DialogFooter,
} from "@/components/ui/dialog"
import { Switch } from "@/components/ui/switch"
import { Analytics } from "@vercel/analytics/next"
import { SpeedInsights } from "@vercel/speed-insights/next"
import { applyChoice, analyticsAllowed, type Choice } from "@/lib/consent"
import { observe, persist } from "@/lib/local-consent"
function beforeSend<T>(data: T) {
  return analyticsAllowed() ? data : null
}
export function CookieSettings({
  locale,
  children,
  copy: t,
}: {
  locale: "vi" | "en"
  children: React.ReactNode
  copy: Dictionary["cookies"]
}) {
  const [choice, setChoice] = useState<Choice | null | undefined>(undefined)
  const [closed, close] = useState(false)
  const [error, setError] = useState(false)
  const [isOpen, setOpen] = useState(false)
  const opener = useRef<HTMLElement | null>(null)
  function open(from: HTMLElement | null) {
    opener.current = from
    setError(false)
    setOpen(true)
  }
  function receive(c: Choice | null, failed = false, initial = false) {
    setChoice(c)
    setError(failed)
    if (!failed) {
      close(false)
      if (!initial) setOpen(false)
    }
  }
  const frame = useRef<HTMLIFrameElement>(null)
  const host = "https://dev.signapse.cloud"

  const [measuring, measure] = useState(false)
  const pending = useRef<number | undefined>(undefined)
  useEffect(() => {
    const dev = location.origin === "https://dev-dashboard.signapse.cloud"
    let last = ""
    function sync(c: Choice | null, failed = false) {
      clearTimeout(pending.current)
      const key = JSON.stringify(c)
      if (!failed && last === key) return
      const initial = !last
      last = key
      applyChoice(failed ? null : c)
      receive(failed ? null : c, failed, initial)
      // Never sample an earlier page load retroactively.
      measure((current) =>
        Boolean(
          !failed &&
          c?.analytics &&
          (current || c.time <= performance.timeOrigin)
        )
      )
    }
    function message(e: MessageEvent) {
      if (
        e.source !== frame.current?.contentWindow ||
        e.origin !== host ||
        e.data?.type !== "consent"
      )
        return
      sync(e.data.choice, e.data.error)
    }
    function refresh() {
      frame.current?.contentWindow?.postMessage({ type: "read" }, host)
    }
    if (!dev) {
      const stop = observe((c) => sync(c))
      return stop
    }
    window.addEventListener("message", message)
    window.addEventListener("pageshow", refresh)
    document.addEventListener("visibilitychange", refresh)
    if (frame.current) frame.current.src = host + "/consent-bridge"
    const timeout = setTimeout(() => {
      if (!last) sync(null, true)
    }, 6000)
    return () => {
      clearTimeout(timeout)
      clearTimeout(pending.current)
      window.removeEventListener("message", message)
      window.removeEventListener("pageshow", refresh)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [])
  function save(preferences: boolean, analytics: boolean) {
    if (location.origin !== "https://dev-dashboard.signapse.cloud") {
      if (!persist(preferences, analytics)) setError(true)
      else setOpen(false)
      return
    }
    clearTimeout(pending.current)
    pending.current = window.setTimeout(() => {
      applyChoice(null)
      measure(false)
      receive(null, true)
    }, 4000)
    frame.current?.contentWindow?.postMessage(
      { type: "save", preferences, analytics },
      host
    )
  }
  const actions = (
    <>
      <Button type="button" variant="outline" onClick={() => save(true, true)}>
        {t.accept}
      </Button>
      <Button
        type="button"
        variant="outline"
        onClick={() => save(false, false)}
      >
        {t.reject}
      </Button>
    </>
  )
  const info = (
    <>
      {t.body}{" "}
      <a
        className="underline underline-offset-4 hover:text-foreground"
        href={host + "/" + locale + "/cookie-policy"}
      >
        {t.link}
      </a>
    </>
  )
  const failure = error && (
    <p className="text-sm text-destructive" role="alert">
      {t.error}
    </p>
  )
  return (
    <>
      <CookieSettingsContext.Provider value={open}>
        {children}
      </CookieSettingsContext.Provider>
      <iframe hidden ref={frame} title={t.title} />
      {measuring && (
        <>
          <SpeedInsights beforeSend={beforeSend} />
          <Analytics beforeSend={beforeSend} />
        </>
      )}
      {choice === null && !closed && (
        <section
          hidden={isOpen}
          aria-label={t.title}
          data-consent=""
          className="fixed inset-x-4 bottom-4 z-50 ml-auto grid max-h-[75dvh] max-w-lg gap-3 overflow-y-auto rounded-xl border bg-popover p-4 text-sm text-popover-foreground shadow-lg [&[hidden]]:hidden"
        >
          <header className="flex items-center justify-between">
            <h2 className="font-medium">{t.title}</h2>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t.close}
              onClick={() => close(true)}
            >
              <XIcon />
            </Button>
          </header>
          <p className="text-muted-foreground">{info}</p>
          {failure}
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            {actions}
            <Button variant="secondary" onClick={(e) => open(e.currentTarget)}>
              {t.custom}
            </Button>
          </div>
        </section>
      )}
      <Dialog open={isOpen} onOpenChange={setOpen}>
        <DialogContent
          closeLabel={t.close}
          finalFocus={opener}
          className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"
        >
          <DialogHeader>
            <DialogTitle>{t.title}</DialogTitle>
            <DialogDescription>{info}</DialogDescription>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">{t.record}</p>
          <form
            key={choice?.time ?? 0}
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault()
              const data = new FormData(e.currentTarget)
              save(data.has("preferences"), data.has("analytics"))
            }}
          >
            <div className="divide-y rounded-lg border px-3">
              {(["essential", "preferences", "analytics"] as const).map(
                (name) => {
                  const label = name === "preferences" ? t.prefs : t[name]
                  return (
                    <label
                      key={name}
                      className="flex min-h-11 items-center justify-between gap-4 py-2"
                    >
                      {label}
                      <Switch
                        name={name}
                        disabled={name === "essential"}
                        defaultChecked={
                          name === "essential" || (choice?.[name] ?? false)
                        }
                      />
                    </label>
                  )
                }
              )}
            </div>
            {failure}
            <DialogFooter>
              {actions}
              <Button type="submit">{t.save}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
