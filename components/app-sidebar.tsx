"use client"

import * as React from "react"
import {Suspense} from "react"
import {NavMain} from "@/components/nav-main"
import {NavUser, NavUserSkeleton} from "@/components/nav-user"
import {Sidebar, SidebarContent, SidebarFooter, SidebarHeader, useSidebar,} from "@/components/ui/sidebar"
import {NavSecondary} from "@/components/nav-secondary";
import {NavArchive} from "@/components/nav-archive";
import {NavUsefulLinks} from "@/components/nav-useful-links";
import {SiteBrand} from "@/components/site-brand";
import {useIsTablet} from "@/hooks/use-mobile";

export function AppSidebar({...props}: React.ComponentProps<typeof Sidebar>) {
    const {isMobile, setOpen, setOpenMobile} = useSidebar()
    const isTablet = useIsTablet()

    // On mobile the sidebar is a sheet, and on tablets an expanded sidebar squeezes the page; close it (or
    // collapse it back to icons) once a link inside is followed. Handled here, as clicks bubble up, so every
    // nav group gets it (even links to the current page, which don't change the pathname).
    const closeOnLinkClick = React.useCallback((event: React.MouseEvent<HTMLElement>) => {
        if (!(event.target instanceof Element && event.target.closest("a[href]"))) return
        if (isMobile) setOpenMobile(false)
        else if (isTablet) setOpen(false)
    }, [isMobile, isTablet, setOpen, setOpenMobile])

    return (
        <Sidebar className="top-(--header-height) h-[calc(100svh-var(--header-height))]"
                 collapsible={isTablet ? "icon" : "offcanvas"} {...props}>
            <SidebarHeader onClick={closeOnLinkClick}>
                {/* Below md the site header has no room for the brand, so it lives here instead. */}
                <SiteBrand className="h-8 px-2 md:hidden"/>
            </SidebarHeader>
            <SidebarContent onClick={closeOnLinkClick}>
                <NavMain/>
                <NavArchive/>
                <NavUsefulLinks/>
                {/*<NavDocuments items={data.documents} />*/}
                {/*<NavSecondary items={data.navSecondary} className="mt-auto" />*/}
            </SidebarContent>
            {/* Clear of the home indicator when the sidebar is a full-height sheet in the installed app. */}
            <SidebarFooter className="pb-[calc(var(--spacing)*2+env(safe-area-inset-bottom))]">
                <NavSecondary/>
                <Suspense fallback={<NavUserSkeleton/>}>
                    <NavUser/>
                </Suspense>
            </SidebarFooter>
        </Sidebar>
    )
}
