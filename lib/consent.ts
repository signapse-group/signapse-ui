"use client"
import { useSyncExternalStore } from "react"
export type Choice = {
  preferences: boolean
  analytics: boolean
  time: number
  version: 1
  since: number
}
let active: Choice | null = null
const subscribers = new Set<() => void>()
function subscribe(f: () => void) {
  subscribers.add(f)
  return () => {
    subscribers.delete(f)
  }
}
export function preferencesAllowed() {
  return Boolean(active?.preferences)
}
export function analyticsAllowed() {
  return Boolean(active?.analytics)
}
export function usePreferences() {
  return useSyncExternalStore(subscribe, preferencesAllowed, () => false)
}
export function preferenceStore(kind: "localStorage" | "sessionStorage") {
  if (!preferencesAllowed() || typeof window === "undefined") return null
  try {
    return window[kind]
  } catch {
    return null
  }
}
function erase() {
  for (const name of [
    "sidebar_state",
    "signapse-browser-time-zone",
    "signapse-pref-generation",
  ]) {
    try {
      document.cookie = name + "=; Max-Age=0; Path=/; SameSite=Lax"
    } catch {
      /* blocked */
    }
  }
  try {
    for (const name of Object.keys(localStorage)) {
      if (
        [
          "theme",
          "signapse.assistant-launcher-position",
          "signapse.assistant-launcher-side",
          "signapse:market-charts:calendar-layer:v1",
        ].includes(name) ||
        name.startsWith("signapse:market-charts:indicators:") ||
        name.startsWith("signapse:graph-view-demo:")
      )
        localStorage.removeItem(name)
    }
  } catch {
    /* blocked */
  }
  try {
    sessionStorage.removeItem("economic-calendar-reading-position")
  } catch {
    /* blocked */
  }
}
export function applyChoice(choice: Choice | null) {
  const wasMeasuring = analyticsAllowed()
  active = choice
  // A new opt-in must never resurrect preferences left behind while the dashboard was closed.
  try {
    if (!choice?.preferences) erase()
    else {
      const generation = "signapse-pref-generation=" + choice.since
      if (!document.cookie.split("; ").includes(generation)) {
        erase()
        document.cookie =
          generation + "; Path=/; Secure; SameSite=Strict; Max-Age=15552000"
      }
    }
  } catch {
    active = null
  }
  subscribers.forEach((f) => f())
  if (wasMeasuring && !analyticsAllowed() && (window.va || window.si)) {
    // Discard provider queues and observers. beforeSend sees the revoked state first.
    // A queued vital may already have passed beforeSend before the withdrawal.
    const policy = document.createElement("meta")
    policy.httpEquiv = "Content-Security-Policy"
    policy.content = "connect-src 'none'"
    document.head.append(policy)
    window.location.reload()
  }
}

export function onPreferenceGrant(restore: () => void) {
  let previous = preferencesAllowed()
  return subscribe(() => {
    const allowed = preferencesAllowed()
    if (!previous && allowed) restore()
    previous = allowed
  })
}
