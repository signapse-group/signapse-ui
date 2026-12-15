// @vitest-environment jsdom

import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { EconomicCalendarListSkeleton } from "@/app/[lang]/(main)/economic-calendar/(list)/page-skeleton"
import { en } from "@/app/lib/i18n/dictionaries/en"

describe("EconomicCalendarListSkeleton", () => {
  it("keeps date navigation, metadata, and the week strip in responsive order", () => {
    render(<EconomicCalendarListSkeleton dictionary={en} />)

    const region = screen.getByRole("region", {
      name: en.navigation.economicCalendar,
    })
    expect(region).toHaveAttribute("aria-busy", "true")

    const dateStrip = region.firstElementChild
    expect(dateStrip?.children).toHaveLength(3)

    const [navigation, metadata, weekStrip] = Array.from(
      dateStrip?.children ?? []
    )
    expect(navigation).toHaveClass("order-1", "items-center")
    const navigationPlaceholders = navigation.querySelectorAll(
      '[data-slot="skeleton"]'
    )
    expect(navigationPlaceholders).toHaveLength(4)
    expect(navigationPlaceholders[1]).toHaveClass(
      "size-11",
      "min-[768px]:size-8"
    )
    expect(navigationPlaceholders[2]).toHaveClass(
      "size-11",
      "min-[768px]:size-8"
    )

    expect(metadata).toHaveClass("order-3", "min-[768px]:order-2")
    expect(metadata.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(4)
    expect(metadata.querySelector('[data-slot="skeleton"]')).toHaveClass(
      "inline-flex",
      "min-[768px]:hidden",
      "min-[1440px]:inline-flex"
    )

    expect(weekStrip).toHaveClass("order-2", "min-[768px]:order-3")
    expect(weekStrip.children).toHaveLength(7)
  })
})
