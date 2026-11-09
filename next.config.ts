import type {NextConfig} from "next";
import {initOpenNextCloudflareForDev} from "@opennextjs/cloudflare";

const nextConfig: NextConfig = {
    async redirects() {
        return [
            {
                source: "/pr/:id",
                destination: "/product/:id",
                permanent: true,
            },
            {
                source: "/loc/:id",
                destination: "/location/:id",
                permanent: true,
            },
        ];
    }
};

export default nextConfig;

// Lets `next dev` see Cloudflare bindings.
initOpenNextCloudflareForDev();
