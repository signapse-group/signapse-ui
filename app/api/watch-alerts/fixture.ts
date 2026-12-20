import "server-only"
import { isP0FixtureModeEnabled } from "@/app/lib/dev-auth-mode"

export function watchFixtureEnabled() {
  return (
    isP0FixtureModeEnabled() &&
    process.env.SIGNAPSE_WATCH_ALERTS_FIXTURE === "1" &&
    process.env.API_BASE_URL === "http://127.0.0.1:58123" &&
    Boolean(process.env.WATCH_FIXTURE_TOKEN)
  )
}
