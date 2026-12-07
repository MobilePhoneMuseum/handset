import type {MetadataRoute} from "next";

// Served at /manifest.webmanifest. A manifest can't vary its colours by colour scheme, so they match the light theme
// (the viewport themeColor in app/layout.tsx covers dark mode where the browser supports it).
export default function manifest(): MetadataRoute.Manifest {
    return {
        id: "/",
        name: "Handset",
        short_name: "Handset",
        description: "The Mobile Phone Museum librarian toolkit.",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "any",
        background_color: "#ffffff",
        theme_color: "#ffffff",
        icons: [
            {src: "/web-app-manifest-192x192.png", sizes: "192x192", type: "image/png", purpose: "any"},
            {src: "/web-app-manifest-512x512.png", sizes: "512x512", type: "image/png", purpose: "any"},
            {src: "/web-app-manifest-maskable-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable"},
        ],
        shortcuts: [
            {name: "Quick Scan", url: "/quick-scan"},
            {name: "Products", url: "/products"},
            {name: "Locations", url: "/locations"},
        ],
    };
}
