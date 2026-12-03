import type {MetadataRoute} from "next";

// Served at /manifest.webmanifest. Colours are the hex equivalents of the oklch theme tokens in globals.css.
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
        theme_color: "#0069a8",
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
