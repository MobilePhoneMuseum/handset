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

export function AppSidebar({...props}: React.ComponentProps<typeof Sidebar>) {
    const {isMobile, setOpenMobile} = useSidebar()

    // On mobile the sidebar is a sheet; close it once a link inside is followed. Handled here, as clicks
    // bubble up, so every nav group gets it (even links to the current page, which don't change the pathname).
    const closeOnLinkClick = React.useCallback((event: React.MouseEvent<HTMLElement>) => {
        if (isMobile && event.target instanceof Element && event.target.closest("a[href]")) {
            setOpenMobile(false)
        }
    }, [isMobile, setOpenMobile])

    return (
        <Sidebar className="top-(--header-height) h-[calc(100svh-var(--header-height))]"
                 collapsible="offcanvas" {...props}>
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
            <SidebarFooter>
                <NavSecondary/>
                <Suspense fallback={<NavUserSkeleton/>}>
                    <NavUser/>
                </Suspense>
            </SidebarFooter>
        </Sidebar>
    )
}
