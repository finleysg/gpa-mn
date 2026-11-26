"use server"

import { requirePermission } from "../_lib/require-section-access"
import {
    createContentItem,
    updateContentItem,
    archiveContentItem,
    restoreContentItem,
    revertToVersion,
    getPageBySectionAndSlug,
} from "@repo/database"
import type { ContentType } from "@repo/types"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { contentTypeConfigs } from "../_lib/content-config"
import { revalidateWeb } from "../_lib/revalidate-web"

const HARDCODED_USER = "admin"

const PAGE_SLUG_BLOCKLIST: Record<string, string[]> = {
    adopt: ["available", "our-process", "why-gpa-mn", "support"],
    volunteer: [],
    donate: [],
}

const webPathMap: Record<ContentType, string[]> = {
    sectionHeader: ["/"],
    pageHeader: ["/"],
    adoptionStep: ["/adopt/our-process"],
    volunteerRole: ["/", "/volunteer"],
    donationOption: ["/donate"],
    aboutPage: ["/about"],
    beforeYouApply: ["/adopt/our-process"],
    requiredReading: ["/adopt/our-process"],
    postAdoptionSupport: ["/adopt/support"],
    lostHoundSuggestion: ["/lost-hound"],
    lostHoundStep: ["/lost-hound"],
    whyGreyhound: ["/adopt"],
    whyChooseUs: ["/adopt/why-gpa-mn"],
    page: ["/adopt", "/volunteer", "/donate"],
}

async function revalidateWebPaths(contentType: ContentType) {
    const tags =
        contentType === "page" || contentType === "volunteerRole" ? ["search-manifest"] : []
    await revalidateWeb(webPathMap[contentType], tags)
}

function slugify(title: string): string {
    return title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "")
}

function parseContentFormData(
    contentType: ContentType,
    formData: FormData,
): Record<string, unknown> {
    switch (contentType) {
        case "sectionHeader":
            return {
                title: formData.get("title") as string,
                description: (formData.get("description") as string) || undefined,
                location: (formData.get("location") as string) || undefined,
            }
        case "pageHeader":
            return {
                title: formData.get("title") as string,
                highlight: (formData.get("highlight") as string) || undefined,
                description: (formData.get("description") as string) || undefined,
                variant: (formData.get("variant") as string) || "default",
                location: (formData.get("location") as string) || undefined,
            }
        case "adoptionStep": {
            const details: string[] = []
            for (const [key, value] of formData.entries()) {
                if (key.startsWith("details[") && typeof value === "string" && value.trim()) {
                    details.push(value.trim())
                }
            }
            return {
                step: Number(formData.get("step")),
                title: formData.get("title") as string,
                description: formData.get("description") as string,
                details,
                icon: formData.get("icon") as string,
            }
        }
        case "volunteerRole":
            return {
                title: formData.get("title") as string,
                description: formData.get("description") as string,
                icon: formData.get("icon") as string,
                commitment: formData.get("commitment") as string,
            }
        case "requiredReading":
            return {
                title: formData.get("title") as string,
                author: formData.get("author") as string,
                description: formData.get("description") as string,
                purchaseUrl: formData.get("purchaseUrl") as string,
                order: Number(formData.get("order") ?? 0),
            }
        case "donationOption": {
            const embedHtml = (formData.get("embedHtml") as string)?.trim() || undefined
            return {
                title: formData.get("title") as string,
                description: formData.get("description") as string,
                icon: formData.get("icon") as string,
                ...(embedHtml ? { embedHtml } : {}),
            }
        }
        case "postAdoptionSupport":
        case "lostHoundSuggestion":
        case "whyGreyhound":
            return {
                title: formData.get("title") as string,
                description: formData.get("description") as string,
                icon: formData.get("icon") as string,
            }
        case "lostHoundStep":
            return {
                text: formData.get("text") as string,
            }
        case "aboutPage":
        case "whyChooseUs":
            return {
                title: formData.get("title") as string,
                body: formData.get("body") as string,
            }
        case "beforeYouApply":
            return {
                label: formData.get("label") as string,
                title: formData.get("title") as string,
                text: formData.get("text") as string,
            }
        case "page":
            return {
                section: formData.get("section") as string,
                title: formData.get("title") as string,
                description: (formData.get("description") as string) || undefined,
                body: formData.get("body") as string,
                printable: formData.get("printable") === "true",
            }
    }
}

export async function createContentAction(contentType: ContentType, formData: FormData) {
    await requirePermission("Content Edit")
    const data = parseContentFormData(contentType, formData)
    const config = contentTypeConfigs[contentType]

    let slug: string
    if (contentType === "lostHoundStep") {
        const text = (data.text as string) || ""
        if (!text.trim()) {
            return { errors: ["Step text is required"] }
        }
        slug = `step-${Date.now()}`
    } else {
        if (!data.title) {
            return { errors: ["Title is required"] }
        }
        slug = slugify(data.title as string)
    }

    if (contentType === "page") {
        const section = data.section as string
        const blocklist = PAGE_SLUG_BLOCKLIST[section] ?? []
        if (blocklist.includes(slug)) {
            return {
                errors: [
                    `The slug "${slug}" conflicts with an existing ${section} page. Choose a different title.`,
                ],
            }
        }
        const existing = await getPageBySectionAndSlug(section, slug)
        if (existing) {
            return { errors: [`A page with this title already exists in the ${section} section.`] }
        }
    }

    const result = await createContentItem(contentType, slug, data, HARDCODED_USER)

    if (contentType === "page") {
        const section = data.section as string
        redirect(`/${section}-pages/${result.id}`)
    }

    redirect(`/${config.slug}/${result.id}`)
}

export async function updateContentAction(
    contentType: ContentType,
    contentItemId: number,
    formData: FormData,
) {
    await requirePermission("Content Edit")
    const data = parseContentFormData(contentType, formData)
    const changeNote = (formData.get("changeNote") as string) || undefined
    const config = contentTypeConfigs[contentType]

    if (contentType === "lostHoundStep") {
        if (!(data.text as string)?.trim()) {
            return { errors: ["Step text is required"] }
        }
    } else if (!data.title) {
        return { errors: ["Title is required"] }
    }

    await updateContentItem(contentItemId, data, HARDCODED_USER, changeNote)
    revalidatePath(`/${config.slug}/${contentItemId}`)
    revalidateWebPaths(contentType)
    return { success: true as const }
}

export async function archiveContentAction(
    contentItemId: number,
    contentType: ContentType,
    redirectSlug?: string,
) {
    await requirePermission("Content Edit")
    const config = contentTypeConfigs[contentType]
    await archiveContentItem(contentItemId)
    redirect(`/${redirectSlug ?? config.slug}`)
}

export async function restoreContentAction(
    contentItemId: number,
    contentType: ContentType,
    redirectSlug?: string,
) {
    await requirePermission("Content Edit")
    const config = contentTypeConfigs[contentType]
    await restoreContentItem(contentItemId)
    revalidatePath(`/${redirectSlug ?? config.slug}`)
    await revalidateWebPaths(contentType)
}

export async function revertContentAction(
    contentType: ContentType,
    contentItemId: number,
    targetVersionId: number,
) {
    await requirePermission("Content Edit")
    const config = contentTypeConfigs[contentType]
    await revertToVersion(contentItemId, targetVersionId, HARDCODED_USER)
    revalidatePath(`/${config.slug}/${contentItemId}`)
    revalidateWebPaths(contentType)
}
