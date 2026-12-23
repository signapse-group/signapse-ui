// @vitest-environment jsdom
import { expect, it } from "vitest"
import { applyChoice, preferenceStore, analyticsAllowed } from "@/lib/consent"
it("gates preference stores and clears only Signapse options on withdrawal", () => {
  const choice = {
    version: 1 as const,
    preferences: true,
    analytics: false,
    time: 10,
    since: 10,
  }
  expect(preferenceStore("localStorage")).toBeNull()
  applyChoice(choice)
  expect(analyticsAllowed()).toBe(false)
  preferenceStore("localStorage")?.setItem("theme", "dark")
  localStorage.setItem("signapse:market-charts:indicators:v1:8", "[]")
  sessionStorage.setItem("economic-calendar-reading-position", "test")
  localStorage.setItem("__clerk_environment", "fixture")
  applyChoice(null)
  expect(localStorage.getItem("theme")).toBeNull()
  expect(
    localStorage.getItem("signapse:market-charts:indicators:v1:8")
  ).toBeNull()
  expect(sessionStorage.length).toBe(0)
  expect(localStorage.getItem("__clerk_environment")).toBe("fixture")
})
