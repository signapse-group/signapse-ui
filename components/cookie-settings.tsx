"use client"
import { useEffect, useRef, useState } from "react"
import styles from "./consent.module.css"
import { Cookie } from "lucide-react"
import { Analytics } from "@vercel/analytics/next"
import { SpeedInsights } from "@vercel/speed-insights/next"
import { applyChoice, analyticsAllowed, type Choice } from "@/lib/consent"
import { observe, persist } from "@/lib/local-consent"
function beforeSend<T>(data: T) {
  return analyticsAllowed() ? data : null
}
export function CookieSettings({
  locale,
  copy: t,
}: {
  locale: "vi" | "en"
  copy: Record<
    | "title"
    | "body"
    | "link"
    | "record"
    | "essential"
    | "prefs"
    | "analytics"
    | "accept"
    | "reject"
    | "custom"
    | "save"
    | "close"
    | "error",
    string
  >
}) {
  const [choice, setChoice] = useState<Choice | null | undefined>(undefined)
  const [closed, close] = useState(false)
  const [error, setError] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  function open(from: HTMLElement) {
    opener.current = from
    setError(false)
    dialog.current?.showModal()
  }
  function receive(c: Choice | null, failed = false) {
    setChoice(c)
    setError(failed)
    if (!failed) {
      close(false)
      dialog.current?.close()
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
      last = key
      applyChoice(failed ? null : c)
      receive(failed ? null : c, failed)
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
      else dialog.current?.close()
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
      <button type="button" onClick={() => save(true, true)}>
        {t.accept}
      </button>
      <button type="button" onClick={() => save(false, false)}>
        {t.reject}
      </button>
    </>
  )
  const info = (
    <p>
      {t.body} <a href={host + "/" + locale + "/cookie-policy"}>{t.link}</a>
    </p>
  )
  const failure = error && <p role="alert">{t.error}</p>
  return (
    <>
      <iframe hidden ref={frame} title={t.title} />
      <button
        className={styles.trigger}
        aria-label={t.title}
        title={t.title}
        onClick={(e) => open(e.currentTarget)}
      >
        <Cookie size={18} />
      </button>
      {measuring && (
        <>
          <SpeedInsights beforeSend={beforeSend} />
          <Analytics beforeSend={beforeSend} />
        </>
      )}
      {choice === null && !closed && (
        <section aria-label={t.title} className={styles.panel} data-consent="">
          <header>
            <h2>{t.title}</h2>
            <button aria-label={t.close} onClick={() => close(true)}>
              ×
            </button>
          </header>
          {info}
          {failure}
          <div className={styles.actions}>
            {actions}
            <button onClick={(e) => open(e.currentTarget)}>{t.custom}</button>
          </div>
        </section>
      )}
      <dialog
        ref={dialog}
        className={styles.panel}
        aria-labelledby="consent-title"
        onClose={() => {
          dialog.current?.querySelector("form")?.reset()
          opener.current?.focus()
        }}
      >
        <header>
          <h2 id="consent-title">{t.title}</h2>
          <button aria-label={t.close} onClick={() => dialog.current?.close()}>
            ×
          </button>
        </header>
        {info}
        <p className="break-words">{t.record}</p>
        <form
          key={choice?.time ?? 0}
          onSubmit={(e) => {
            e.preventDefault()
            const data = new FormData(e.currentTarget)
            save(data.has("preferences"), data.has("analytics"))
          }}
        >
          <label>
            <input type="checkbox" checked disabled />
            {t.essential}
          </label>
          <label>
            <input
              type="checkbox"
              name="preferences"
              defaultChecked={choice?.preferences ?? false}
            />
            {t.prefs}
          </label>
          <label>
            <input
              type="checkbox"
              name="analytics"
              defaultChecked={choice?.analytics ?? false}
            />
            {t.analytics}
          </label>
          {failure}
          <div className={styles.actions}>
            {actions}
            <button type="submit">{t.save}</button>
          </div>
        </form>
      </dialog>
    </>
  )
}
