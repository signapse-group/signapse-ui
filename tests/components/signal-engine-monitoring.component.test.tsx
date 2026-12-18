// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it } from "vitest"

import {
  MonitoringPreview,
  monitoringTraces,
  reconcileSnapshot,
} from "../fixtures/signal-engine-monitoring"

afterEach(cleanup)

it.each(monitoringTraces)(
  "keeps the draft across %s recovery",
  (_, waiting, gap, result) => {
    const initial = { revision: 1, status: waiting }
    const view = render(<MonitoringPreview snapshot={initial} />)
    expect(screen.getByRole("status").textContent).toBe(waiting)
    fireEvent.change(screen.getByLabelText("Draft"), {
      target: { value: "keep" },
    })
    const blocked = { revision: 2, status: gap }
    view.rerender(
      <MonitoringPreview snapshot={reconcileSnapshot(initial, blocked)} />
    )
    expect(screen.getByRole("status").textContent).toBe(gap)
    expect(reconcileSnapshot(blocked, initial)).toBe(blocked)
    expect(reconcileSnapshot(blocked, blocked)).toBe(blocked)
    const latest = { revision: 4, status: result }
    view.rerender(
      <MonitoringPreview snapshot={reconcileSnapshot(blocked, latest)} />
    )
    expect(screen.getByRole("status").textContent).toBe("Synchronizing")
    view.rerender(<MonitoringPreview snapshot={latest} />)
    expect(screen.getByRole("status").textContent).toBe(result)
    expect(screen.getByDisplayValue("keep")).toBeTruthy()
  }
)
