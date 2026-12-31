import { parse, format, isSameMonth, startOfToday } from "date-fns"
import {
    getLatestVersions,
    getEvents as dbGetEvents,
    getEvent as dbGetEvent,
    getPhotos,
    getPhotoByVariant,
    getContentItemBySlug,
    getPageBySectionAndSlug,
} from "@repo/database"
import type {
    SectionHeaderData,
    PageHeaderData,
    AdoptionStepData,
    VolunteerRoleData,
    DonationOptionData,
    AboutPageData,
    BeforeYouApplyData,
    RequiredReadingData,
    PostAdoptionSupportData,
    LostHoundSuggestionData,
    LostHoundStepData,
    WhyGreyhoundData,
    WhyChooseUsData,
    PageData,
    PageSection,
} from "@repo/types"

function getPhotoUrl(s3Key: string): string {
    const bucket = process.env.S3_BUCKET_NAME
    const region = process.env.S3_REGION ?? "us-west-2"
    return `https://${bucket}.s3.${region}.amazonaws.com/${s3Key}`
}

// ── Events ──

export type WebEvent = {
    id: number
    title: string
    date: string
    startDate: string
    endDate: string | null
    startDateIso: string
    endDateIso: string | null
    recurrence: string
    time: string
    location: string
    type: "Annual" | "Fundraiser" | "Monthly" | "Weekly" | "Seasonal" | "Special"
    description: string
    longDescription: string
    showUpcoming: boolean
    featured: boolean
    featuredOrder: number
    nextOccurrenceIso: string
    image?: string
    mobileImage?: string
    paypalButtonLabel: string | null
    paypalAddToCartHtml: string | null
    paypalViewCartHtml: string | null
}

type DbEvent = Awaited<ReturnType<typeof dbGetEvents>>[number]

function formatIsoDate(iso: string): string {
    const d = parse(iso, "yyyy-MM-dd", new Date())
    return format(d, "MMMM d, yyyy")
}

function buildDisplayDate(event: DbEvent): string {
    const start = parse(event.startDate, "yyyy-MM-dd", new Date())

    if (event.recurrence === "weekly") {
        return `Every ${format(start, "EEEE")}`
    }

    if (event.recurrence === "monthly_by_date") {
        return `Monthly on the ${format(start, "do")}`
    }

    if (event.recurrence === "monthly_by_weekday") {
        const weekNumber = Math.ceil(start.getDate() / 7)
        const ordinals = ["1st", "2nd", "3rd", "4th", "5th"]
        return `${ordinals[weekNumber - 1]} ${format(start, "EEEE")} of each month`
    }

    if (event.endDate) {
        const end = parse(event.endDate, "yyyy-MM-dd", new Date())
        if (isSameMonth(start, end)) {
            return `${format(start, "MMMM")} ${format(start, "d")}–${format(end, "d")}, ${format(start, "yyyy")}`
        }
        return `${format(start, "MMMM d")}–${format(end, "MMMM d")}, ${format(end, "yyyy")}`
    }

    return format(start, "MMMM d, yyyy")
}

// Returns the next occurrence of an event on or after today. Recurring events
// store the recurrence origin in startDate, which is usually far in the past;
// this projects that to the next real-world occurrence so events sort by when
// they actually happen, not when the recurrence began.
export function computeNextOccurrence(event: DbEvent, today: Date = startOfToday()): Date {
    const start = parse(event.startDate, "yyyy-MM-dd", new Date())

    if (event.recurrence === "weekly") {
        const targetDow = start.getDay()
        const daysUntil = (targetDow - today.getDay() + 7) % 7
        const next = new Date(today)
        next.setDate(today.getDate() + daysUntil)
        return next
    }

    if (event.recurrence === "monthly_by_date") {
        const dayOfMonth = start.getDate()
        const candidate = new Date(today.getFullYear(), today.getMonth(), dayOfMonth)
        if (candidate < today) {
            return new Date(today.getFullYear(), today.getMonth() + 1, dayOfMonth)
        }
        return candidate
    }

    if (event.recurrence === "monthly_by_weekday") {
        const targetDow = start.getDay()
        const weekNumber = Math.ceil(start.getDate() / 7)
        const findNth = (year: number, month: number): Date | null => {
            const matches: Date[] = []
            for (let d = 1; d <= 31; d++) {
                const candidate = new Date(year, month, d)
                if (candidate.getMonth() !== month) break
                if (candidate.getDay() === targetDow) matches.push(candidate)
            }
            return matches[weekNumber - 1] ?? null
        }
        const thisMonth = findNth(today.getFullYear(), today.getMonth())
        if (thisMonth && thisMonth >= today) return thisMonth
        const nextMonth = findNth(today.getFullYear(), today.getMonth() + 1)
        return nextMonth ?? start
    }

    // "once": use the stored date even if it's in the past, so admin-flagged
    // upcoming events still have a stable sort key.
    return start
}

async function toWebEvent(event: DbEvent): Promise<WebEvent> {
    const [eventPhotos, mobilePhoto] = await Promise.all([
        getPhotos("event", event.id),
        getPhotoByVariant("event", event.id, "mobile"),
    ])
    const photo = eventPhotos[0]
    const image = photo ? getPhotoUrl(photo.s3Key) : undefined
    const mobileImage = mobilePhoto ? getPhotoUrl(mobilePhoto.s3Key) : undefined
    return {
        ...fixHyphens({
            id: event.id,
            title: event.title,
            date: buildDisplayDate(event),
            startDate: formatIsoDate(event.startDate),
            endDate: event.endDate ? formatIsoDate(event.endDate) : null,
            startDateIso: event.startDate,
            endDateIso: event.endDate,
            recurrence: event.recurrence,
            time: event.time,
            location: event.location,
            type: event.type,
            description: event.description,
            longDescription: event.longDescription,
            showUpcoming: event.showUpcoming,
            featured: event.featured,
            featuredOrder: event.featuredOrder,
            nextOccurrenceIso: format(computeNextOccurrence(event), "yyyy-MM-dd"),
        }),
        image,
        mobileImage,
        paypalButtonLabel: event.paypalButtonLabel,
        paypalAddToCartHtml: event.paypalAddToCartHtml,
        paypalViewCartHtml: event.paypalViewCartHtml,
    }
}

export async function getEvents(): Promise<WebEvent[]> {
    const events = await dbGetEvents()
    return Promise.all(events.map(toWebEvent))
}

export async function getEvent(id: number): Promise<WebEvent | undefined> {
    // Non-numeric URLs like /events/foo arrive as NaN, which the database rejects.
    if (!Number.isSafeInteger(id)) return undefined
    const event = await dbGetEvent(id)
    if (!event) return undefined
    return toWebEvent(event)
}

// ── Hero images ──

export async function getHeroImages(): Promise<string[]> {
    const homeItem = await getContentItemBySlug("pageHeader", "home")
    if (!homeItem) return []
    const photos = await getPhotos("content", homeItem.id)
    return photos.map((p) => getPhotoUrl(p.s3Key))
}

// ── Text processing ──

// Replace regular hyphens in "GPA-MN" / "gpa-mn" with non-breaking hyphens (U+2011)
// so the browser never line-breaks the name. URLs are skipped so embedded
// gpa-mn substrings (e.g. inside an S3 bucket hostname) aren't mangled.
export function fixHyphens<T>(value: T): T {
    if (typeof value === "string") {
        return value.replace(/https?:\/\/\S+|gpa-mn/gi, (match) => {
            if (match.startsWith("http")) return match
            return match.replace("-", "\u2011")
        }) as T
    }
    if (Array.isArray(value)) {
        return value.map(fixHyphens) as T
    }
    if (value !== null && typeof value === "object") {
        const out: Record<string, unknown> = {}
        for (const [k, v] of Object.entries(value)) {
            out[k] = fixHyphens(v)
        }
        return out as T
    }
    return value
}

// ── Versioned content helpers ──

function extractData<T>(results: { item: unknown; version: { data: unknown } }[]): T[] {
    return results.map((r) => fixHyphens(r.version.data as T))
}

function extractSingle<T>(results: { item: unknown; version: { data: unknown } }[]): T | undefined {
    return results[0] ? fixHyphens(results[0].version.data as T) : undefined
}

// ── Content type fetchers ──

// Cache header fetches within a request to avoid duplicate DB queries
// when multiple getSectionHeader/getPageHeader calls run in parallel
let sectionHeadersPromise: Promise<Awaited<ReturnType<typeof getLatestVersions>>> | null = null
let pageHeadersPromise: Promise<Awaited<ReturnType<typeof getLatestVersions>>> | null = null

function getAllSectionHeaders() {
    if (!sectionHeadersPromise) {
        sectionHeadersPromise = getLatestVersions("sectionHeader").finally(() => {
            sectionHeadersPromise = null
        })
    }
    return sectionHeadersPromise
}

function getAllPageHeaders() {
    if (!pageHeadersPromise) {
        pageHeadersPromise = getLatestVersions("pageHeader").finally(() => {
            pageHeadersPromise = null
        })
    }
    return pageHeadersPromise
}

export async function getSectionHeaders(): Promise<SectionHeaderData[]> {
    const results = await getAllSectionHeaders()
    return extractData<SectionHeaderData>(results)
}

export async function getSectionHeader(location: string): Promise<SectionHeaderData> {
    const results = await getAllSectionHeaders()
    const match = results.find((r) => (r.version.data as SectionHeaderData).location === location)
    if (!match) throw new Error(`Section header not found: ${location}`)
    return fixHyphens(match.version.data as SectionHeaderData)
}

export async function getSectionHeaderOptional(
    location: string,
): Promise<SectionHeaderData | undefined> {
    const results = await getAllSectionHeaders()
    const match = results.find((r) => (r.version.data as SectionHeaderData).location === location)
    if (!match) return undefined
    return fixHyphens(match.version.data as SectionHeaderData)
}

export async function getPageHeaders(): Promise<PageHeaderData[]> {
    const results = await getAllPageHeaders()
    return extractData<PageHeaderData>(results)
}

export async function getPageHeader(location: string): Promise<PageHeaderData> {
    const results = await getAllPageHeaders()
    const match = results.find((r) => (r.version.data as PageHeaderData).location === location)
    if (!match) throw new Error(`Page header not found: ${location}`)
    return fixHyphens(match.version.data as PageHeaderData)
}

export async function getAdoptionSteps(): Promise<AdoptionStepData[]> {
    const results = await getLatestVersions("adoptionStep")
    return extractData<AdoptionStepData>(results)
}

export async function getVolunteerRoles(): Promise<VolunteerRoleData[]> {
    const results = await getLatestVersions("volunteerRole")
    return extractData<VolunteerRoleData>(results)
}

export async function getDonationOptions(): Promise<DonationOptionData[]> {
    const results = await getLatestVersions("donationOption")
    return extractData<DonationOptionData>(results)
}

export async function getWhyGreyhounds(): Promise<WhyGreyhoundData[]> {
    const results = await getLatestVersions("whyGreyhound")
    return extractData<WhyGreyhoundData>(results)
}

export async function getPostAdoptionSupport(): Promise<PostAdoptionSupportData[]> {
    const results = await getLatestVersions("postAdoptionSupport")
    return extractData<PostAdoptionSupportData>(results)
}

export async function getLostHoundSuggestions(): Promise<LostHoundSuggestionData[]> {
    const results = await getLatestVersions("lostHoundSuggestion")
    return extractData<LostHoundSuggestionData>(results)
}

export async function getLostHoundSteps(): Promise<LostHoundStepData[]> {
    const results = await getLatestVersions("lostHoundStep")
    return extractData<LostHoundStepData>(results)
}

export async function getAboutPage(): Promise<AboutPageData | undefined> {
    const results = await getLatestVersions("aboutPage")
    return extractSingle<AboutPageData>(results)
}

export async function getBeforeYouApply(): Promise<BeforeYouApplyData | undefined> {
    const results = await getLatestVersions("beforeYouApply")
    return extractSingle<BeforeYouApplyData>(results)
}

export async function getRequiredReading(): Promise<RequiredReadingData[]> {
    const results = await getLatestVersions("requiredReading")
    const books = extractData<RequiredReadingData>(results)
    return books.sort((a, b) => a.order - b.order)
}

export async function getWhyChooseUs(): Promise<WhyChooseUsData | undefined> {
    const results = await getLatestVersions("whyChooseUs")
    return extractSingle<WhyChooseUsData>(results)
}

export async function getPage(section: PageSection, slug: string): Promise<PageData | null> {
    const result = await getPageBySectionAndSlug(section, slug)
    if (!result) return null
    return fixHyphens(result.version.data as PageData)
}
