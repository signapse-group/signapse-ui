// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { SignalV2Panel } from "@/app/[lang]/(main)/market-charts/signal-v2-panel"
import { SignalBuilder } from "@/app/[lang]/(main)/market-charts/signal-builder"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { btcTask } from "../fixtures/watch-alerts"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const id = btcTask.id
const pin = btcTask.drawingId!
const name = "Private M15"
const t = en.marketCharts.signalBuilder
it("does not subscribe to the shared analyst or send a manual assessment while private is primary", async () => {
  const task = {
    ...btcTask,
    destination: "LOCAL",
    analysis: {
      stage: "RETEST",
      gate: "WAIT",
      level: null,
      atr: null,
      version: 1,
      digest: null,
      summary: "Private evidence",
      entry: null,
    },
  }
  const http = vi.fn(async () =>
    Response.json({
      stream: task.streamId,
      tasks: [task],
      assessment: null,
      background: true,
      autoSend: false,
      manualSend: true,
      target: null,
      primary: { scope: pin, task: id, name, direction: "ALL", visible: true },
    })
  )
  vi.stubGlobal("fetch", http)
  vi.stubGlobal(
    "EventSource",
    class extends EventTarget {
      close() {}
    }
  )
  render(
    <LocalizationProvider locale="en" dictionary={en}>
      <SignalV2Panel workspaceId={1} assetId={2} />
    </LocalizationProvider>
  )
  await screen.findByText("Private evidence")
  expect(http).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole("button")).toBeNull()
})

it("loads the H1 draft and requires a separate confirmation after preview", async () => {
  const data = {
    strategy: pin,
    drawing: pin,
    drawingVersion: 1,
    setRevision: 1,
    mode: "FOLLOW",
    buffer: "0.3",
    tolerance: "0.2",
    deadline: "2027-01-01T00:00:00Z",
    cycles: 2,
    margin: 10,
    cooldownSeconds: 900,
    destination: "f".repeat(64),
    language: "en",
    sharedOptIn: false,
  }
  const fixtures: Record<string, unknown> = {
    revisions: [
      {
        id: pin,
        family: pin,
        revision: 1,
        digest: "c".repeat(64),
        definition: {
          name,
          kind: "STRATEGY",
          goal: "NOTIFY",
          minimum: 0.2,
          maximum: 0.5,
          skills: [],
          required: ["LAST"],
        },
      },
    ],
    drafts: [{ id, version: 1, data }],
    candidates: {
      revision: 1,
      drawings: [
        {
          id: pin,
          version: 1,
          data: {
            tool: "rectangle",
            points: [{ price: 97500 }, { price: 97800 }],
          },
        },
      ],
    },
    center: { tasks: [], analysts: [] },
    preview: {
      id,
      status: "PREVIEW",
      lower: "97500",
      upper: "97800",
      sourceGeneration: 1,
    },
    apply: {
      id,
      status: "ACTIVE",
      lower: "97500",
      upper: "97800",
      sourceGeneration: 1,
    },
  }
  const calls: string[] = []
  vi.stubGlobal("fetch", async (url: string) => {
    const action = url.split("?")[0].split("/").at(-1)!
    calls.push(action)
    return Response.json(fixtures[action])
  })
  render(
    <LocalizationProvider locale="en" dictionary={en}>
      <SignalBuilder
        scope={{ workspaceId: 1, assetId: 2 }}
        target={{
          destination: data.destination,
          label: "Private test",
          type: "PRIVATE",
        }}
        form={undefined}
      />
    </LocalizationProvider>
  )
  fireEvent.click(screen.getByText(t.title))
  fireEvent.click(screen.getByText(t.reload))
  fireEvent.change(await screen.findByLabelText(t.draft), {
    target: { value: id },
  })
  fireEvent.click(screen.getByText(t.preview))
  const confirm = await screen.findByText(t.apply)
  expect(calls).not.toContain("apply")
  fireEvent.click(confirm)
  await screen.findByText(t.created)
  expect(calls.filter((x) => x === "apply")).toHaveLength(1)
})
