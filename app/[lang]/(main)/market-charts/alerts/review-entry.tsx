"use client"

import dynamic from "next/dynamic"

// Keep the fixture import out of the production client graph too.
// KLineChart reads window at import time.
export const AlertReview =
  process.env.NODE_ENV === "development" ||
  process.env.SIGNAPSE_ALERT_REVIEW === "enabled"
    ? dynamic(() => import("./review").then((m) => m.AlertReview), {
        ssr: false,
      })
    : () => null
