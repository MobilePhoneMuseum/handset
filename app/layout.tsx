import type {Metadata, Viewport} from "next";
import "./globals.css";
import {cn} from "@/lib/utils";
import {TooltipProvider} from "@/components/ui/tooltip";
import {AppSidebar} from "@/components/app-sidebar";
import {SidebarInset, SidebarProvider} from "@/components/ui/sidebar";
import {SiteHeader} from "@/components/site-header";
import {ThemeProvider} from "@/components/theme-provider";
import {Toaster} from "@/components/ui/toast";
import {ApolloWrapper} from "@/app/ApolloWrapper";
import {PrinterProvider} from "@/components/printer/printer-provider";
import {galanoGrotesque, mono, monoHeading, montserrat, nokiaFC22} from "@/app/fonts";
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
    themeColor: [
        {media: "(prefers-color-scheme: light)", color: "#ffffff"},
        {media: "(prefers-color-scheme: dark)", color: "#090b0c"},
    ],
};

export default async function RootLayout({children}: LayoutProps<"/">) {
    return (

        <html
            lang="en"
            className={cn("h-full", "antialiased", mono.variable, "font-sans", montserrat.variable, monoHeading.variable, nokiaFC22.variable, galanoGrotesque.variable)}
            suppressHydrationWarning
        >
        <body className="min-h-full flex flex-col">
        <ThemeProvider
            attribute="class"
            defaultTheme="system"
            enableSystem
            disableTransitionOnChange
        >
            <ApolloWrapper>
                <TooltipProvider>
                    <SidebarProvider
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
                                <SidebarInset>
                                    <div className="flex flex-1 flex-col">
                                        <div className="@container/main flex flex-1 flex-col gap-2">
                                            <div className="flex flex-1 flex-col gap-4 py-4 px-2 md:gap-6 md:py-6">
                                                {children}
                                                <Toaster/>
                                            </div>
                                        </div>
                                    </div>
                                </SidebarInset>
                            </div>
                        </PrinterProvider>
                    </SidebarProvider>
                </TooltipProvider>
            </ApolloWrapper>
        </ThemeProvider>
        </body>
        </html>


    );
}
