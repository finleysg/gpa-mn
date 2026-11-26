import type { NextConfig } from "next"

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
}

export default nextConfig
