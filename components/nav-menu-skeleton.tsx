import * as React from "react"
import {SidebarGroup, SidebarGroupLabel, SidebarMenu, SidebarMenuItem} from "@/components/ui/sidebar"
import {Skeleton} from "@/components/ui/skeleton"

const widths = ["w-28", "w-20", "w-24"]

/**
 * Stands in for a session-dependent nav group while the session loads, so it doesn't pop in and push the rest down.
 * Fixed widths, unlike SidebarMenuSkeleton's random ones, so the server render hydrates cleanly.
 */
export function NavMenuSkeleton({count, label, ...props}: React.ComponentProps<typeof SidebarGroup> & {
    count: number
    label?: string
}) {
    return (
        <SidebarGroup aria-hidden="true" {...props}>
            {label && <SidebarGroupLabel>{label}</SidebarGroupLabel>}
            <SidebarMenu>
                {Array.from({length: count}, (_, index) => (
                    <SidebarMenuItem key={index}>
                        <div className="flex h-8 items-center gap-2 px-2">
                            <Skeleton className="size-4 rounded-none"/>
                            <Skeleton className={`h-4 rounded-none ${widths[index % widths.length]}`}/>
                        </div>
                    </SidebarMenuItem>
                ))}
            </SidebarMenu>
        </SidebarGroup>
    )
}
