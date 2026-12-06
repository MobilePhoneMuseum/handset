"use client";
import {Separator} from "@/components/ui/separator"
import {SidebarTrigger} from "@/components/ui/sidebar"
import {useEffect, useSyncExternalStore} from "react";
import {SiteBrand} from "@/components/site-brand";
import {HeaderQuickScanButton} from "@/components/header-quick-scan-button";
import env from "@/lib/env";

// This is optional and can be omitted
export type TitleObserverCallback = (title: string) => void;

function subscribeToTitle(onStoreChange: () => void) {
    const observer = new MutationObserver(onStoreChange);

    // <head> is observed because Next.js does not change title contents but removes and adds <title> node
    observer.observe(document.head, {
        subtree: true,
        characterData: true,
        childList: true,
    });

    return () => observer.disconnect();
}

// Matches the title template in app/layout.tsx ("%s · Handset"), so the header shows just the page title.
const titleSuffix = ` · ${env.siteName || "Handset"}`

export function stripTitleSuffix(title: string) {
    return title.endsWith(titleSuffix) ? title.slice(0, -titleSuffix.length) : title
}

const getTitleSnapshot = () => stripTitleSuffix(document.title)

// The server has no document, so hydration renders an empty title before switching to document.title
const getServerTitleSnapshot = () => ""

export function useTitleObserver(onTitleChange?: TitleObserverCallback) {
    const title = useSyncExternalStore(subscribeToTitle, getTitleSnapshot, getServerTitleSnapshot);

    // As mentioned earlier this is optional and can be omitted
    useEffect(() => {
        if (title !== "" && onTitleChange)
            onTitleChange(title);
    }, [onTitleChange, title]);

    return title;
}

export function SiteHeader() {
    const title = useTitleObserver()
    return (
        <header
            className="sticky top-0 z-50 flex h-(--header-height) w-full shrink-0 items-center gap-2 border-b bg-background transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)">
            <div className="flex w-full items-center justify-between gap-1 px-4 lg:gap-2 lg:px-6">
                <div className="flex min-w-0 items-center gap-1 lg:gap-2">
                    <SidebarTrigger className="-ml-1 shrink-0"/>
                    <Separator
                        orientation="vertical"
                        className="mx-2 h-4 data-vertical:self-auto"
                    />
                    {/* Below md only the logo icon stays here; the full brand moves into the sidebar, see AppSidebar. */}
                    <SiteBrand compact/>
                    <Separator
                        orientation="vertical"
                        className="mx-2 h-4 data-vertical:self-auto max-md:hidden"
                    />
                    {/* Not a heading: each page supplies its own h1 (PageHeadbar or the home hero). */}
                    <span className="min-w-0 truncate text-base font-medium">{title}</span>
                </div>
                <HeaderQuickScanButton/>
            </div>
        </header>
    )
}
