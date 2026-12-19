import type { Task } from "@/app/lib/watch-alerts"

export const watchScope = { workspaceId: 1, assetId: 1 }
export const selectedRectangle = {
  drawingId: "00000000-0000-4000-8000-000000000001",
  version: 1,
  setRevision: 1,
}
export const watchTask: Task = {
  ...selectedRectangle,
  id: "00000000-0000-4000-8000-000000000002",
  control: 1,
  revision: 1,
  status: "ACTIVE",
  gap: null,
  verified: "2026-12-18T09:00:00.010Z",
  muted: false,
  changed: false,
  lower: "100",
  upper: "102",
  deadline: "2026-12-19T09:00:00Z",
  language: "en",
  destination: "fixture-private",
  delivery: null,
  occurred: null,
  attempts: 0,
}
