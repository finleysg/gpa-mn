import { cleanup, fireEvent, render, within } from "@testing-library/react"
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

describe("event calendar month list", () => {
    function renderList() {
        vi.useFakeTimers()
        vi.setSystemTime(new Date(2026, 11, 13, 12))

        const { getByTestId } = render(
            <EventCalendar
                events={[
                    event(1, "2026-11-20", { date: "November 20, 2026" }),
                    event(2, "2026-12-05", { date: "December 5, 2026" }),
                    event(3, "2026-12-20", { date: "December 20, 2026" }),
                    event(4, "2027-01-09", { date: "January 9, 2027" }),
                    event(5, "2026-08-02", {
                        recurrence: "monthly",
                        date: "Monthly on the 15th",
                        nextOccurrenceIso: "2026-12-15",
                    }),
                ]}
            />,
        )
        const list = within(getByTestId("calendar-event-list"))
        const hrefs = () => list.queryAllByRole("link").map((link) => link.getAttribute("href"))
        return { list, hrefs }
    }

    it("defaults to the current month, including earlier days of that month", () => {
        const { list, hrefs } = renderList()
        expect(list.getByText("December 2026")).toBeTruthy()
        expect(hrefs()).toEqual(["/events/2", "/events/5", "/events/3"])
    })

    it("pages forward and back a month at a time", () => {
        const { list, hrefs } = renderList()

        fireEvent.click(list.getByRole("button", { name: "Next month" }))
        expect(list.getByText("January 2027")).toBeTruthy()
        expect(hrefs()).toEqual(["/events/4", "/events/5"])

        fireEvent.click(list.getByRole("button", { name: "Previous month" }))
        fireEvent.click(list.getByRole("button", { name: "Previous month" }))
        expect(list.getByText("November 2026")).toBeTruthy()
        expect(hrefs()).toEqual(["/events/5", "/events/1"])
    })
})
