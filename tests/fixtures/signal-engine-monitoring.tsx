// Local P1 scenarios. These snapshots are not a published BE response.
export const monitoringTraces = [
  ["quote", "Replaying quotes", "Missing quote history", "Entered range once"],
  [
    "breakout",
    "Waiting for H1",
    "Breakout invalidated by correction",
    "Review required",
  ],
  [
    "news",
    "Waiting for release data",
    "Missing P95 baseline",
    "Review latest release",
  ],
  ["private", "Checking permissions", "Drawing removed", "Private task paused"],
  ["delivery", "Checking delivery", "Delivery unknown", "Task complete"],
] as const

type Snapshot = {
  revision: number
  status: string
}

export function reconcileSnapshot(current: Snapshot, next: Snapshot) {
  if (next.revision <= current.revision) return current
  if (next.revision !== current.revision + 1) return null
  return next
}

export function MonitoringPreview({ snapshot }: { snapshot: Snapshot | null }) {
  return (
    <section aria-label="XAU/USD">
      <div role="status">{snapshot?.status ?? "Synchronizing"}</div>
      <textarea aria-label="Draft" />
    </section>
  )
}
