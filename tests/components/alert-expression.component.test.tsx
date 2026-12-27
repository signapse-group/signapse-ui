// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import {
  ConditionPreview,
  Conditions,
  leaf,
  type Rule,
  type Preview,
} from "@/app/[lang]/(main)/market-charts/alerts/conditions"

afterEach(cleanup)

const value: Rule = {
  logic: "AND",
  not: false,
  event: leaf({ id: "event", operator: "crossAbove", price: "4500" }),
  children: [
    {
      id: "group",
      logic: "OR",
      not: false,
      children: [
        leaf({ id: "news", operator: "withinLast" }),
        leaf({ id: "result", operator: "recentlyReleased", duration: "10" }),
      ],
    },
    leaf({ id: "upcoming", not: true, operator: "upcoming", duration: "30" }),
    leaf({ id: "ceiling", operator: "lt", price: "4550" }),
  ],
}
const preview: Preview = {
  status: "trigger",
  time: "19:31",
  eventTime: true,
  outcome: true,
  matched: 4,
  rows: Object.fromEntries(
    ["event", "news", "result", "upcoming", "ceiling"].map((id) => [
      id,
      { result: id !== "result", detail: "" },
    ])
  ),
  groups: {
    root: { before: true, after: true },
    group: { before: true, after: true },
  },
}
const props = { value, asset: "XAU/USD", lang: "en" as const }

it("navigates the mixed rule by keyboard without submitting and distinguishes its outcome from the count", async () => {
  const submit = vi.fn()
  const user = userEvent.setup()
  render(
    <>
      <div data-condition-id="event">
        <select aria-label="Outside" />
      </div>
      <form onSubmit={submit}>
        <ConditionPreview {...props} preview={preview} />
        <Conditions {...props} preview={preview} onChange={vi.fn()} />
      </form>
    </>
  )
  const header = screen.getByRole("region", { name: "Live condition preview" })
  expect(header).toHaveTextContent("4/5 conditions matched")
  expect(header).toHaveTextContent(/Rule · True · Would trigger/)
  expect(header.textContent?.replaceAll(" ", "")).toContain(
    "C1AND(C2ORC3)ANDNOTC4ANDC5"
  )
  const controls = screen.getAllByRole("combobox", { name: "Type" })
  expect(controls).toHaveLength(5)
  for (const [index, control] of controls.entries()) {
    const button = screen.getByRole("button", {
      name: new RegExp("^C" + (index + 1) + " · "),
    })
    const scroll = vi.fn()
    control.scrollIntoView = scroll
    button.focus()
    await user.keyboard("{Enter}")
    expect(control).toHaveFocus()
    expect(scroll).toHaveBeenCalled()
  }
  expect(submit).not.toHaveBeenCalled()
})

it("offers live tracking only after the event resolves and does not expose backend identifiers", async () => {
  const follow = vi.fn()
  const user = userEvent.setup()
  const event = { ...preview, matched: 0, outcome: null }
  const { rerender } = render(
    <ConditionPreview
      {...props}
      onFollowLive={follow}
      preview={{ ...event, status: "pending" }}
    />
  )
  expect(screen.getByRole("status")).toHaveTextContent(/Waiting for data.*1 s/)
  expect(screen.queryByRole("button", { name: "Follow live" })).toBeNull()
  rerender(
    <ConditionPreview
      {...props}
      onFollowLive={follow}
      preview={{ ...event, status: "skipped", reason: "EVENT_TIMEOUT" }}
    />
  )
  expect(screen.getByText("0/5 conditions matched")).toBeVisible()
  expect(screen.getByRole("status")).toHaveTextContent(
    /Event skipped.*1 s.*next event/
  )
  expect(screen.queryByText(/EVENT_TIMEOUT/)).toBeNull()
  await user.click(screen.getByRole("button", { name: "Follow live" }))
  expect(follow).toHaveBeenCalledOnce()
})

it("does not use a price fallback or confuse temporary gaps with validation failures", () => {
  const { rerender } = render(
    <ConditionPreview {...props} currentPrice={4500} />
  )
  expect(screen.queryByText(/4,500/)).toBeNull()
  const gap = {
    ...preview,
    status: "waiting" as const,
    reason: "MISSING_DATA",
    eventTime: false,
    outcome: null,
  }
  rerender(<ConditionPreview {...props} preview={gap} />)
  expect(screen.getByRole("status")).toHaveTextContent("You can still save.")
  rerender(
    <ConditionPreview {...props} preview={{ ...gap, issue: "contradictory" }} />
  )
  expect(screen.getByRole("status")).not.toHaveTextContent(
    "You can still save."
  )
})
