"use client"

import * as React from "react"
import {Suspense} from "react"
import {NavMain} from "@/components/nav-main"
import {NavUser, NavUserSkeleton} from "@/components/nav-user"
import {Sidebar, SidebarContent, SidebarFooter, SidebarHeader,} from "@/components/ui/sidebar"
import {NavSecondary} from "@/components/nav-secondary";
import {NavArchive} from "@/components/nav-archive";
import {NavUsefulLinks} from "@/components/nav-useful-links";
import {SiteBrand} from "@/components/site-brand";

export function AppSidebar({...props}: React.ComponentProps<typeof Sidebar>) {
    return (
        <Sidebar className="top-(--header-height) h-[calc(100svh-var(--header-height))]"
                 collapsible="offcanvas" {...props}>
            <SidebarHeader>
                {/* Below md the site header has no room for the brand, so it lives here instead. */}
                <SiteBrand className="h-8 px-2 md:hidden"/>
            </SidebarHeader>
            <SidebarContent>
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
