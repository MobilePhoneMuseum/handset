import type {NextConfig} from "next";
import {initOpenNextCloudflareForDev} from "@opennextjs/cloudflare";

// TODO: a full CSP (script-src/connect-src/img-src) needs nonces and testing with WebUSB, the webcam
// scanner and Directus assets; until then only framing is restricted.
const securityHeaders = [
    {key: "Content-Security-Policy", value: "frame-ancestors 'none'"},
    {key: "X-Frame-Options", value: "DENY"},
    {key: "X-Content-Type-Options", value: "nosniff"},
    {key: "Referrer-Policy", value: "strict-origin-when-cross-origin"},
];

const nextConfig: NextConfig = {
    async headers() {
        return [
            {
                source: "/:path*",
                headers: securityHeaders,
            },
        ];
    },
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
    },
    allowedDevOrigins: ["dev.handset.mobilephonemuseum.com"]
};

export default nextConfig;

// Lets `next dev` see Cloudflare bindings.
initOpenNextCloudflareForDev();
