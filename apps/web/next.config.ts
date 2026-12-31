import type { NextConfig } from "next"

// Addresses from the previous gpa-mn.org site that have a clear match here.
// Old pages without a match (e.g. /merchandise, /partners) are left to 404.
const oldSiteRedirects: Record<string, string> = {
    "/adopt/available_hounds": "/adopt/available",
    "/adopt/greyhound-right-you": "/adopt",
    "/adopt/greyhound-right-you/greyhound-faq": "/adopt",
    "/adopt/our-process/grey-match": "/adopt/our-process",
    "/adopt/our-process/conditions-ownership": "/adopt/our-process",
    "/adopt/pay-adoption-fee-online": "/adopt/our-process",
    "/adopt/post-adoption-resources": "/adopt/support",
    "/foster": "/volunteer",
    "/events/calendar": "/events",
    "/events/meet-greets": "/events",
    "/events/racetoraise": "/events",
    "/events/greyfest": "/events",
    "/events/member-appreciation": "/events",
    "/events/sunday-como-walk": "/events",
    "/resources": "/about",
    "/resources/who-we-are": "/about",
    "/resources/contact": "/about/contact",
    "/resources/participating-vets": "/adopt/participating-vets",
    "/lost-hound/lost-hound": "/lost-hound",
    "/lost-hound/lost-hound-form": "/lost-hound",
}

// Temporary, because the application forms are expected to move.
const oldSiteFormRedirects: Record<string, string> = {
    "/adopt/adoption-application": "/apply-original",
    "/foster/foster-application": "/foster-apply-original",
}

const nextConfig: NextConfig = {
    output: "standalone",
    transpilePackages: ["@repo/ui", "@repo/database", "@repo/types"],
    images: {
        remotePatterns: [
            {
                protocol: "https",
                hostname: "gpa-mn-s3-390341412292-us-east-2-an.s3.us-east-2.amazonaws.com",
            },
            {
                protocol: "https",
                hostname: "cdn.rescuegroups.org",
            },
        ],
    },
    async redirects() {
        return [
            ...Object.entries(oldSiteRedirects).map(([source, destination]) => ({
                source,
                destination,
                permanent: true,
            })),
            ...Object.entries(oldSiteFormRedirects).map(([source, destination]) => ({
                source,
                destination,
                permanent: false,
            })),
        ]
    },
}

export default nextConfig
