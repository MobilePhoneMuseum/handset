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
import {useSession} from "@/lib/auth/auth-client"
import * as React from "react";

export function NavMain({...props}) {
    const {data: session} = useSession()

    if (!session?.user) {
        return null
    }

    return (
        <SidebarGroup>
            <SidebarGroupContent className="flex flex-col gap-2">
                <SidebarMenu>
                    <SidebarMenuItem>
                        <Link href="/products/new">
                            <SidebarMenuButton
                                tooltip="Quickly create a new Product"
                                className="min-w-8 bg-primary text-primary-foreground duration-200 ease-linear hover:bg-primary/90 hover:text-primary-foreground active:bg-primary/90 active:text-primary-foreground"
                            >
                                <HugeiconsIcon icon={PlusSignCircleIcon} strokeWidth={2}/>
                                <span>New Product</span>
                            </SidebarMenuButton>
                        </Link>
                    </SidebarMenuItem>
                    <SidebarMenuItem>
                        <Link href="/quick-scan">
                            <SidebarMenuButton tooltip="Scan a label or IMEI">
                                <HugeiconsIcon icon={QrCodeScanIcon} strokeWidth={2}/>
                                <span>Quick Scan</span>
                            </SidebarMenuButton>
                        </Link>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarGroupContent>
        </SidebarGroup>
    )
}
