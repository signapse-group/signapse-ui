import { spawn, type ChildProcess } from "node:child_process"
import { randomUUID } from "node:crypto"
import { once } from "node:events"
import { createServer } from "node:net"
import { resolve } from "node:path"
import { setTimeout as delay } from "node:timers/promises"

import { http, passthrough } from "msw"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { server } from "../support/msw"

let fixtureProcess: ChildProcess
let baseUrl: string

beforeAll(async () => {
  const reservation = createServer().listen(0, "127.0.0.1")
  await once(reservation, "listening")
  const address = reservation.address()
  if (!address || typeof address === "string")
    throw new Error("No fixture port")
  await new Promise<void>((done) => reservation.close(() => done()))
  baseUrl = `http://127.0.0.1:${address.port}`
  fixtureProcess = spawn(
    process.execPath,
    [resolve("tests/fixtures/fixture-server.mjs")],
    {
      env: {
        PATH: process.env.PATH,
        NODE_ENV: "test",
        FIXTURE_PORT: String(address.port),
      },
    }
  )
  const [output] = await once(fixtureProcess.stdout!, "data")
  expect(output.toString()).toContain("P0 fixture server listening")
})

beforeEach(() => server.use(http.all(`${baseUrl}/*`, () => passthrough())))

afterAll(async () => {
  if (!fixtureProcess || fixtureProcess.exitCode !== null) return
  const exited = once(fixtureProcess, "exit")
  fixtureProcess.kill()
  await exited
})

function run() {
  const testRunId = randomUUID()
  const headers = { "x-signapse-test-run-id": testRunId }
  return {
    get: (path: string, signal?: AbortSignal) =>
      fetch(`${baseUrl}${path}`, { headers, signal }),
    post: (path: string, body: BodyInit) =>
      fetch(`${baseUrl}${path}`, { method: "POST", headers, body }),
    postJson: (path: string, body: Record<string, unknown>) =>
      fetch(`${baseUrl}${path}`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    async control(path: string, data: Record<string, unknown> = {}) {
      const response = await fetch(`${baseUrl}/__test/${path}`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(data),
      })
      expect(response.ok).toBe(true)
    },
    async state() {
      return (await fetch(`${baseUrl}/__test/state`, { headers })).json()
    },
  }
}

describe("P0 fixture response lifetime", () => {
  it.each([
    ["enable", true],
    ["disable", false],
  ])(
    "keeps the SMTP configuration unchanged for repeated %s requests",
    async (action, enabled) => {
      const fixture = run()
      const initial = await (await fixture.get("/smtp-configuration")).json()
      let current = initial

      if (current.enabled !== enabled) {
        const firstChange = await fixture.postJson(
          `/smtp-configuration/${action}`,
          {
            configurationId: current.configurationId,
            version: current.version,
          }
        )
        expect(firstChange.status).toBe(200)
        current = await firstChange.json()
      }

      const request = {
        configurationId: current.configurationId,
        version: current.version,
      }
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const response = await fixture.postJson(
          `/smtp-configuration/${action}`,
          request
        )
        expect(response.status).toBe(200)
        const result = await response.json()
        expect(result).toEqual(current)
        expect(result.enabled).toBe(enabled)
        expect(result.version).toBe(current.version)
      }

      expect((await fixture.state()).smtpConfiguration).toEqual(current)
    }
  )

  it.each([
    ["image-upload-failure-first", 0],
    ["image-upload-failure-second", 1],
    ["image-upload-failure-no-index", undefined],
    ["image-upload-failure-invalid-index", 2],
  ])(
    "keeps a failed multipart note atomic for %s",
    async (scenario, expectedImageIndex) => {
      const fixture = run()
      await fixture.control("permissions", {
        permissions: ["personal-note:create", "personal-note:read"],
      })
      await fixture.control("scenario", {
        route: "/me/notes",
        method: "POST",
        scenario,
      })

      const before = await (await fixture.get("/me/notes")).json()
      const formData = new FormData()
      formData.append(
        "request",
        new Blob(
          [
            JSON.stringify({
              title: null,
              content: [
                {
                  type: "p",
                  children: [
                    { text: "Draft" },
                    { type: "img", imageIndex: 0, children: [{ text: "" }] },
                    { type: "img", imageIndex: 1, children: [{ text: "" }] },
                  ],
                },
              ],
              contentSchemaVersion: 1,
            }),
          ],
          { type: "application/json" }
        )
      )
      formData.append(
        "images",
        new File(["first"], "first.png", { type: "image/png" })
      )
      formData.append(
        "images",
        new File(["second"], "second.png", { type: "image/png" })
      )

      const failed = await fixture.post("/me/notes", formData)
      expect(failed.status).toBe(502)
      const error = await failed.json()
      expect(error).toMatchObject({
        message: expect.any(String),
        timestamp: expect.any(String),
      })
      if (expectedImageIndex === undefined) {
        expect(error).not.toHaveProperty("imageIndex")
      } else {
        expect(error.imageIndex).toBe(expectedImageIndex)
      }

      const after = await (await fixture.get("/me/notes")).json()
      expect(after.totalElements).toBe(before.totalElements)
    }
  )

  it("accepts and reads back prompt content by Unicode code point limit", async () => {
    const headers = {
      "x-signapse-test-run-id": randomUUID(),
      "Content-Type": "application/json",
    }
    const path = "/system-prompts/SIGNAL_ENGINE_ASSESSMENT"
    const content = `{asOfTime}${"😀".repeat(9_990)}`
    const save = (value: string) =>
      fetch(`${baseUrl}${path}`, {
        method: "PUT",
        headers,
        body: JSON.stringify({ content: value }),
      })

    expect((await save(content)).status).toBe(200)
    expect((await save(content + "😀")).status).toBe(400)
    const saved = await (await fetch(`${baseUrl}${path}`, { headers })).json()
    expect(saved.content).toBe(content)
  })

  it.each(["delayed", "pending"])(
    "holds %s until the test changes its scenario, isolated by run",
    async (scenario) => {
      const fixture = run()
      const other = run()
      const controller = new AbortController()
      const controlPath =
        scenario === "delayed" ? "scenario" : "feedback-scenario"
      const path =
        scenario === "delayed"
          ? "/contact-requests"
          : "/me/feedback-submissions"
      const data = { route: path, method: "GET", scenario }
      await fixture.control(controlPath, data)
      let settled = false
      const response = fixture.get(path, controller.signal).then((result) => {
        settled = true
        return result
      })
      // Attach rejection handling before cleanup aborts a failed assertion.
      void response.catch(() => {})
      try {
        await expect
          .poll(async () => (await fixture.state()).requests.length)
          .toBe(1)
        await delay(500)
        expect(settled).toBe(false)
        expect((await other.get(path)).ok).toBe(true)
        await fixture.control(controlPath, { ...data, scenario: "success" })
        expect((await response).ok).toBe(true)
        expect((await fixture.state()).pendingRequests).toBe(0)
      } finally {
        controller.abort()
      }
    }
  )

  it("removes aborted pending requests and closes them on reset", async () => {
    const fixture = run()
    await fixture.control("scenario", {
      route: "/contact-requests",
      method: "GET",
      scenario: "delayed",
    })
    const controller = new AbortController()
    const response = fixture.get("/contact-requests", controller.signal)
    void response.catch(() => {})
    try {
      await expect
        .poll(async () => (await fixture.state()).pendingRequests)
        .toBe(1)
      controller.abort()
      await expect(response).rejects.toThrow()
      await expect
        .poll(async () => (await fixture.state()).pendingRequests)
        .toBe(0)

      const resetResponse = fixture.get("/contact-requests")
      await expect
        .poll(async () => (await fixture.state()).pendingRequests)
        .toBe(1)
      await fixture.control("reset")
      expect(await (await resetResponse).text()).toBe("")
      expect((await fixture.state()).requests).toEqual([])
    } finally {
      controller.abort()
      await fixture.control("reset")
    }
  })

  it("disconnects once for reconnect, then keeps SSE open until reset", async () => {
    const fixture = run()
    await fixture.control("scenario", {
      route: "/market-charts/live",
      method: "GET",
      scenario: "reconnect",
    })
    const path = "/market-charts/live?assetId=101&timeframe=1h"
    const first = await fixture.get(path)
    expect(await first.text()).toContain("RECONNECTING")
    const controller = new AbortController()
    try {
      const stream = await fixture.get(path, controller.signal)
      const reader = stream.body!.getReader()
      let events = ""
      while (!events.includes("event: price")) {
        const chunk = await reader.read()
        expect(chunk.done).toBe(false)
        events += new TextDecoder().decode(chunk.value)
      }
      expect(events).toContain("SUBSCRIBED")
      let settled = false
      const next = reader.read().then((chunk) => {
        settled = true
        return chunk
      })
      void next.catch(() => {})
      await delay(550)
      expect(settled).toBe(false)
      expect((await fixture.state()).streamConnections).toBe(2)
      await fixture.control("reset")
      expect((await next).done).toBe(true)
    } finally {
      controller.abort()
      await fixture.control("reset")
    }
  })
})
