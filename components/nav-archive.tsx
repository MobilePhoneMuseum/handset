"use client"

import {
    SidebarGroup,
    SidebarGroupContent,
    SidebarGroupLabel,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
} from "@/components/ui/sidebar"
import {HugeiconsIcon} from "@hugeicons/react"
import {FlipPhoneIcon, LandPlotIcon, PackageIcon} from "@hugeicons/core-free-icons"
import Link from "next/link"
import {usePathname} from "next/navigation"
import {useSession} from "@/lib/auth/auth-client"
import {NavMenuSkeleton} from "@/components/nav-menu-skeleton"
import * as React from "react";

// A section is active on its list page and on its pages, including the singular detail routes (e.g. /product/123).
export function isSectionActive(pathname: string | null, sections: string[]) {
    if (!pathname) return false
    return sections.some((section) => pathname === section || pathname.startsWith(`${section}/`))
}

export function NavArchive({...props}) {
    const {data: session, isPending} = useSession()
    const pathname = usePathname()

    if (isPending) {
        return <NavMenuSkeleton count={3} label="Archive Management" {...props}/>
    }

    if (!session?.user) {
        return null
    }

    return (
        <SidebarGroup {...props}>
            <SidebarGroupLabel>Archive Management</SidebarGroupLabel>
            <SidebarGroupContent>
                <SidebarMenu>
                    <SidebarMenuItem key="locations">
                        <SidebarMenuButton render={<Link href="/locations/"/>}
                                           isActive={isSectionActive(pathname, ["/locations", "/location"])}
                                           tooltip="Locations">
                            <HugeiconsIcon icon={LandPlotIcon} strokeWidth={2}/>
                            <span>Locations</span>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                    <SidebarMenuItem key="products">
                        <SidebarMenuButton render={<Link href="/products/"/>}
                                           isActive={isSectionActive(pathname, ["/products", "/product"])}
                                           tooltip="Products">
                            <HugeiconsIcon icon={FlipPhoneIcon} strokeWidth={2}/>
                            <span>Products</span>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                    <SidebarMenuItem key="assets">
                        <SidebarMenuButton render={<Link href="/assets/"/>}
                                           isActive={isSectionActive(pathname, ["/assets", "/asset"])}
                                           tooltip="Assets">
                            <HugeiconsIcon icon={PackageIcon} strokeWidth={2}/>
                            <span>Assets</span>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarGroupContent>
        </SidebarGroup>
    )
}
