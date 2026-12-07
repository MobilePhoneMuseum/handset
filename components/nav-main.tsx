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
import {Kbd, KbdGroup} from "@/components/ui/kbd"

// The "g" then "s" shortcut (see KeyboardShortcuts).
const quickScanKeys = <KbdGroup><Kbd>G</Kbd><Kbd>S</Kbd></KbdGroup>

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
                                           tooltip={{children: <>Scan a label or IMEI {quickScanKeys}</>}}>
                            <HugeiconsIcon icon={QrCodeScanIcon} strokeWidth={2}/>
                            <span>Quick Scan</span>
                            {/* Visual only: a key sequence can't be expressed in aria-keyshortcuts, and reading it
                                would muddle the link's name. */}
                            <span aria-hidden="true"
                                  className="ml-auto group-data-[collapsible=icon]:hidden pointer-coarse:hidden">
                                {quickScanKeys}
                            </span>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarGroupContent>
        </SidebarGroup>
    )
}
