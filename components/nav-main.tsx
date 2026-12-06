"use client"

import {
    SidebarGroup,
    SidebarGroupContent,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
} from "@/components/ui/sidebar"
import {HugeiconsIcon} from "@hugeicons/react"
import {PlusSignCircleIcon, QrCodeScanIcon} from "@hugeicons/core-free-icons"
import Link from "next/link"
import {usePathname} from "next/navigation"
import {useSession} from "@/lib/auth/auth-client"
import {NavMenuSkeleton} from "@/components/nav-menu-skeleton"
import * as React from "react";

export function NavMain({...props}) {
    const {data: session, isPending} = useSession()
    const pathname = usePathname()

    if (isPending) {
        return <NavMenuSkeleton count={2}/>
    }

    if (!session?.user) {
        return null
    }

    return (
        <SidebarGroup>
            <SidebarGroupContent className="flex flex-col gap-2">
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            render={<Link href="/products/new"/>}
                            isActive={pathname === "/products/new"}
                            tooltip="Quickly create a new Product"
                            className="min-w-8 bg-primary text-primary-foreground duration-200 ease-linear hover:bg-primary/90 hover:text-primary-foreground active:bg-primary/90 active:text-primary-foreground"
                        >
                            <HugeiconsIcon icon={PlusSignCircleIcon} strokeWidth={2}/>
                            <span>New Product</span>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                    <SidebarMenuItem>
                        <SidebarMenuButton render={<Link href="/quick-scan"/>} isActive={pathname === "/quick-scan"}
                                           tooltip="Scan a label or IMEI">
                            <HugeiconsIcon icon={QrCodeScanIcon} strokeWidth={2}/>
                            <span>Quick Scan</span>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarGroupContent>
        </SidebarGroup>
    )
}
