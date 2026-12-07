import type {Metadata, Viewport} from "next";
import "./globals.css";
import {cn} from "@/lib/utils";
import {TooltipProvider} from "@/components/ui/tooltip";
import {AppSidebar} from "@/components/app-sidebar";
import {SidebarInset} from "@/components/ui/sidebar";
import {AppSidebarProvider} from "@/components/app-sidebar-provider";
import {SIDEBAR_COOKIE_NAME} from "@/lib/sidebar-state";
import {cookies} from "next/headers";
import {SiteHeader} from "@/components/site-header";
import {ThemeProvider} from "@/components/theme-provider";
import {Toaster} from "@/components/ui/toast";
import {KeyboardShortcuts} from "@/components/keyboard-shortcuts";
import {ApolloWrapper} from "@/app/ApolloWrapper";
import {PrinterProvider} from "@/components/printer/printer-provider";
import {mono, montserrat, nokiaFC22} from "@/app/fonts";
import env from "@/lib/env";

// Keep in step with the suffix SiteHeader strips from document.title.
const siteName = env.siteName || "Handset";

export const metadata: Metadata = {
    title: {
        template: `%s · ${siteName}`,
        default: siteName,
    },
    description: "A toolkit for librarians.",
    // The SVG follows the browser's light/dark scheme; the .ico is the fallback where SVG favicons aren't supported.
    icons: {
        icon: [
            {url: "/favicon.ico", sizes: "any"},
            {url: "/favicon.svg", type: "image/svg+xml"},
        ],
        // Setting icons here stops Next.js linking app/apple-icon.png automatically.
        apple: {url: "/apple-icon.png", sizes: "180x180", type: "image/png"},
    },
    appleWebApp: {
        capable: true,
        title: siteName,
        statusBarStyle: "default",
    },
};

export const viewport: Viewport = {
    // Lets the installed app reach the screen edges; fixed bars pad themselves with env(safe-area-inset-*).
    viewportFit: "cover",
    themeColor: [
        {media: "(prefers-color-scheme: light)", color: "#ffffff"},
        {media: "(prefers-color-scheme: dark)", color: "#090b0c"},
    ],
};

export default async function RootLayout({children}: LayoutProps<"/">) {
    // Render the desktop sidebar in its saved state, so collapsing it doesn't flash open on every load.
    const sidebarOpen = (await cookies()).get(SIDEBAR_COOKIE_NAME)?.value !== "false"

    return (

        <html
            lang="en"
            className={cn("h-full", "antialiased", mono.variable, "font-sans", montserrat.variable, nokiaFC22.variable)}
            suppressHydrationWarning
        >
        <body
            className="min-h-full flex flex-col pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
        {/* Lets keyboard users jump past the header and sidebar; hidden until focused. */}
        <a href="#main-content"
           className="sr-only z-[100] bg-background text-sm font-medium text-primary ring-2 ring-ring focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:px-4 focus:py-2">
            Skip to content
        </a>
        <ThemeProvider
            attribute="class"
            defaultTheme="system"
            enableSystem
            disableTransitionOnChange
        >
            <ApolloWrapper>
                <TooltipProvider>
                    <AppSidebarProvider
                        defaultOpen={sidebarOpen}
                        className="flex-col"
                        style={
                            {
                                "--sidebar-width": "calc(var(--spacing) * 72)",
                                "--header-height": "calc(var(--spacing) * 12)",
                            } as React.CSSProperties
                        }
                    >
                        <PrinterProvider>
                            <SiteHeader/>
                            <div className="flex flex-1">
                                <AppSidebar/>
                                {/* min-w-0 lets a wide table scroll inside itself instead of widening the page. */}
                                <SidebarInset id="main-content" tabIndex={-1} className="min-w-0 outline-none">
                                    <div className="flex flex-1 flex-col">
                                        <div className="@container/main flex flex-1 flex-col gap-2">
                                            <div className="flex flex-1 flex-col gap-4 py-4 px-2 md:gap-6 md:py-6">
                                                {children}
                                                <Toaster/>
                                                <KeyboardShortcuts/>
                                            </div>
                                        </div>
                                    </div>
                                </SidebarInset>
                            </div>
                        </PrinterProvider>
                    </AppSidebarProvider>
                </TooltipProvider>
            </ApolloWrapper>
        </ThemeProvider>
        </body>
        </html>


    );
}
