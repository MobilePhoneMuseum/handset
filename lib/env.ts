const env = {
    siteName: process.env.NEXT_PUBLIC_SITE_NAME ?? "",
    siteDescription: process.env.NEXT_PUBLIC_SITE_DESCRIPTION ?? "",
    appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "https://mobilephonemuseum.com",
    appShortUrl: process.env.NEXT_PUBLIC_APP_SHORT_URL ?? "https://i.mpm.ax",
    appDirectusUrl: process.env.NEXT_PUBLIC_DIRECTUS_API ?? "https://cms.mobilephonemuseum.com",
    appEnv: process.env.NEXT_PUBLIC_ENVIRONMENT ?? "development",
    isProduction: process.env.NEXT_PUBLIC_ENVIRONMENT === "production",
}

export default env