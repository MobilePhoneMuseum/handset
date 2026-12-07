"use client"

import * as React from "react"
import {SidebarProvider} from "@/components/ui/sidebar"
import {useIsTablet} from "@/hooks/use-mobile"
import {SIDEBAR_COOKIE_MAX_AGE, SIDEBAR_COOKIE_NAME} from "@/lib/sidebar-state"

/**
 * SidebarProvider with a separate tablet state: between md and lg the sidebar starts collapsed to icons (see
 * AppSidebar) whatever the saved desktop state, and opening it there isn't saved.
 */
export function AppSidebarProvider({defaultOpen = true, ...props}: React.ComponentProps<typeof SidebarProvider>) {
    const isTablet = useIsTablet()
    const [desktopOpen, setDesktopOpen] = React.useState(defaultOpen)
    const [tabletOpen, setTabletOpen] = React.useState(false)

    const onOpenChange = React.useCallback((open: boolean) => {
        if (!isTablet) {
            setDesktopOpen(open)
            return
        }
        setTabletOpen(open)
        // SidebarProvider saves every change to its cookie straight after this call; put the desktop state back.
        queueMicrotask(() => {
            document.cookie = `${SIDEBAR_COOKIE_NAME}=${desktopOpen}; path=/; max-age=${SIDEBAR_COOKIE_MAX_AGE}`
        })
    }, [isTablet, desktopOpen])

    return <SidebarProvider open={isTablet ? tabletOpen : desktopOpen} onOpenChange={onOpenChange} {...props}/>
}
