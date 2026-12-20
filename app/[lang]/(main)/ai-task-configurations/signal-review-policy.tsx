"use client"

import { useEffect, useState } from "react"
import { useLocalization } from "@/app/lib/i18n/provider"
import { reviewPolicy, type Policy } from "@/app/lib/signal-engine/v2"
import { Button } from "@/components/ui/button"

const path = "/api/signal-engine/v2/policy"
const options = {
  language: ["vi", "en"],
  emphasis: ["SUMMARY", "ASSUMPTION", "CHANGE"],
  research: ["STANDARD", "ADAPTIVE"],
} as const
const fields = ["language", "emphasis", "research"] as const

export function SignalReviewPolicy({ canUpdate }: { canUpdate: boolean }) {
  const { dictionary } = useLocalization()
  const t = dictionary.aiTaskConfigurations.policy
  const [value, setValue] = useState<Policy>()
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState("")
  const [reload, setReload] = useState(0)
  useEffect(() => {
    const abort = new AbortController()
    fetch(path, { signal: abort.signal, cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error()
        const parsed = reviewPolicy.parse(await res.json())
        if (!abort.signal.aborted) {
          setValue(parsed)
          setNotice("")
        }
      })
      .catch(() => {
        if (!abort.signal.aborted) setNotice(t.error)
      })
    return () => abort.abort()
  }, [reload, t.error])
  async function save() {
    if (!canUpdate || pending || !value) return
    setPending(true)
    try {
      const res = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(value),
      })
      if (res.status === 409) {
        setNotice(t.conflict)
        return
      }
      if (!res.ok) throw new Error()
      setValue(reviewPolicy.parse(await res.json()))
      setNotice(t.saved)
    } catch {
      setNotice(t.error)
    } finally {
      setPending(false)
    }
  }
  return (
    <section
      className="space-y-3 border-t px-4 py-4 md:px-6"
      aria-labelledby="v2-policy"
    >
      <h3 id="v2-policy" className="font-medium">
        {t.heading}{" "}
        {value && (
          <span className="text-muted-foreground">v{value.version}</span>
        )}
      </h3>
      <p className="text-sm text-muted-foreground">{t.help}</p>
      {value && (
        <div className="grid gap-3 md:grid-cols-3">
          {fields.map((field) => (
            <label key={field} className="space-y-1 text-sm">
              {t[field]}
              <select
                className="h-9 w-full rounded-md border bg-background px-2"
                value={value[field]}
                disabled={!canUpdate || pending}
                onChange={(e) => {
                  setValue(
                    reviewPolicy.parse({ ...value, [field]: e.target.value })
                  )
                  setNotice("")
                }}
              >
                {options[field].map((v) => (
                  <option key={v} value={v}>
                    {t[v]}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {canUpdate && value && (
          <Button type="button" size="sm" onClick={save} disabled={pending}>
            {t.save}
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => {
            setValue(undefined)
            setReload((n) => n + 1)
          }}
        >
          {t.reload}
        </Button>
        <span role="status" className="text-sm">
          {notice}
        </span>
      </div>
    </section>
  )
}
