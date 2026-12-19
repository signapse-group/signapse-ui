export type Choice = {
  preferences: boolean
  analytics: boolean
  time: number
  version: 1
  since: number
}
const key = "__Host-signapse-dev-consent"
const seconds = 180 * 86400
export function readChoice(): Choice | null {
  try {
    const raw = document.cookie
      .split("; ")
      .find((x) => x.startsWith(key + "="))
      ?.slice(key.length + 1)
    if (!raw) return null
    const c = JSON.parse(decodeURIComponent(raw))
    if (
      c.version !== 1 ||
      typeof c.preferences !== "boolean" ||
      typeof c.analytics !== "boolean" ||
      !Number.isSafeInteger(c.time) ||
      c.time > Date.now() ||
      Date.now() - c.time >= seconds * 1000 ||
      !Number.isSafeInteger(c.since) ||
      c.since < 0 ||
      c.since > c.time ||
      Boolean(c.since) !== c.preferences
    )
      return null
    return c
  } catch {
    return null
  }
}
export function persist(preferences: boolean, analytics: boolean) {
  const time = Date.now()
  const since = preferences ? readChoice()?.since || time : 0
  const value = { preferences, analytics, time, version: 1, since }
  try {
    document.cookie =
      key +
      "=" +
      encodeURIComponent(JSON.stringify(value)) +
      "; Path=/; Secure; SameSite=Strict; Max-Age=" +
      seconds
    if (JSON.stringify(readChoice()) !== JSON.stringify(value)) return false
    window.dispatchEvent(new Event("cookie-choice"))
    return true
  } catch {
    return false
  }
}
export function observe(notify: (choice: Choice | null) => void) {
  let last: string | undefined
  function sync() {
    const c = readChoice()
    const value = JSON.stringify(c)
    if (last !== value) {
      last = value
      notify(c)
    }
  }
  const channel =
    typeof BroadcastChannel === "function" ? new BroadcastChannel(key) : null
  function broadcast() {
    sync()
    channel?.postMessage("sync")
  }
  channel?.addEventListener("message", sync)
  window.addEventListener("cookie-choice", broadcast)
  window.addEventListener("pageshow", sync)
  document.addEventListener("visibilitychange", sync)
  const timer = setInterval(sync, 1000)
  sync()
  return () => {
    clearInterval(timer)
    channel?.close()
    window.removeEventListener("cookie-choice", broadcast)
    window.removeEventListener("pageshow", sync)
    document.removeEventListener("visibilitychange", sync)
  }
}
