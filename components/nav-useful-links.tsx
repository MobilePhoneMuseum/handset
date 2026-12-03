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
import {DatabaseIcon} from "@hugeicons/core-free-icons"
import Link from "next/link"
import {useSession} from "@/lib/auth/auth-client"
import * as React from "react";
import env from "@/lib/env";

export function NavUsefulLinks({...props}) {
    const {data: session} = useSession()

    if (!session?.user) {
        return null
    }

    return (
        <SidebarGroup {...props}>
            <SidebarGroupLabel>Useful Links</SidebarGroupLabel>
            <SidebarGroupContent>
                <SidebarMenu>
                    <SidebarMenuItem key="directus">
                        <SidebarMenuButton
                            render={<Link href={env.appDirectusUrl} target="_blank" rel="noopener noreferrer"/>}
                            tooltip="Directus">
                            <HugeiconsIcon icon={DatabaseIcon} strokeWidth={2}/>
                            <span>Directus</span>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarGroupContent>
        </SidebarGroup>
    )
}
