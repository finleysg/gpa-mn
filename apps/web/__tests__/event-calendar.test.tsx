import { cleanup, render, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { EventCalendar } from "@/app/_components/event-calendar"
import type { WebEvent } from "@/app/_lib/content"

function event(id: number, startDateIso: string, overrides: Partial<WebEvent> = {}): WebEvent {
    return {
        id,
        title: `Event ${id}`,
        date: "October 3, 2026",
        startDate: "October 3, 2026",
        endDate: null,
        startDateIso,
        endDateIso: null,
        recurrence: "once",
        time: "11:00 AM",
        location: "Minnesota",
        type: "Special",
        description: "",
        longDescription: "",
        showUpcoming: true,
        featured: false,
        featuredOrder: 0,
        nextOccurrenceIso: startDateIso,
        paypalButtonLabel: null,
        paypalAddToCartHtml: null,
        paypalViewCartHtml: null,
        ...overrides,
    }
}

afterEach(() => {
    cleanup()
    vi.useRealTimers()
})

describe("mobile event calendar", () => {
    it("hides completed events on October 1 while keeping today's, ongoing, future, and recurring events", () => {
        vi.useFakeTimers()
        vi.setSystemTime(new Date(2026, 9, 1, 12))

        const { container } = render(
            <EventCalendar
                events={[
                    event(1, "2026-08-09"),
                    event(2, "2026-08-30"),
                    event(3, "2026-09-10"),
                    event(4, "2026-10-03"),
                    event(5, "2026-10-01"),
                    event(6, "2026-09-30", { endDateIso: "2026-10-01" }),
                    event(7, "2026-08-02", {
                        recurrence: "weekly",
                        date: "Every Sunday",
                        nextOccurrenceIso: "2026-10-04",
                    }),
                    event(8, "2026-09-28", { endDateIso: "2026-09-30" }),
                ]}
            />,
        )

        const mobile = within(container.querySelector<HTMLElement>(".md\\:hidden")!)
        expect(mobile.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
            "/events/6",
            "/events/5",
            "/events/4",
            "/events/7",
        ])
    })
})
