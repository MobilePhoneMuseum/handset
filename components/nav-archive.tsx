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
import {FlipPhoneIcon, LandPlotIcon} from "@hugeicons/core-free-icons"
import Link from "next/link"
import {useSession} from "@/lib/auth/auth-client"
import * as React from "react";

export function NavArchive({...props}) {
    const {data: session} = useSession()

    if (!session?.user) {
        return null
    }

    return (
        <SidebarGroup {...props}>
            <SidebarGroupLabel>Archive Management</SidebarGroupLabel>
            <SidebarGroupContent>
                <SidebarMenu>
                    <SidebarMenuItem key="locations">
                        <Link href="/locations/">
                            <SidebarMenuButton tooltip="Locations">
                                <HugeiconsIcon icon={LandPlotIcon} strokeWidth={2}/>
                                <span>Locations</span>
                            </SidebarMenuButton>
                        </Link>
                    </SidebarMenuItem>
                    <SidebarMenuItem key="products">
                        <Link href="/products/">
                            <SidebarMenuButton tooltip="Products">
                                <HugeiconsIcon icon={FlipPhoneIcon} strokeWidth={2}/>
                                <span>Products</span>
                            </SidebarMenuButton>
                        </Link>

                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarGroupContent>
        </SidebarGroup>
    )
}
