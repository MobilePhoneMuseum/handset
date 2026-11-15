"use client"

import {useSyncExternalStore} from "react"
import {HugeiconsIcon} from "@hugeicons/react"
import {SlidersHorizontalIcon} from "@hugeicons/core-free-icons"

import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {SidebarMenuButton, SidebarMenuItem} from "@/components/ui/sidebar"
import {useLabelAutoprint} from "@/hooks/use-local-configuration"

const subscribeToMount = () => () => {
}
const getMountedSnapshot = () => true
const getServerSnapshot = () => false

export function ConfigurationMenu() {
    const isMounted = useSyncExternalStore(subscribeToMount, getMountedSnapshot, getServerSnapshot)
    const [autoprintLabels, setAutoprintLabels] = useLabelAutoprint()

    return (
        <SidebarMenuItem>
            <DropdownMenu>
                <DropdownMenuTrigger
                    render={
                        <SidebarMenuButton>
                            <HugeiconsIcon icon={SlidersHorizontalIcon} className="size-4"/>
                            <span>Configure Handset...</span>
                        </SidebarMenuButton>
                    }
                />
                <DropdownMenuContent align="start" side="right">
                    <DropdownMenuGroup>
                        <DropdownMenuLabel>Labels</DropdownMenuLabel>
                        <DropdownMenuCheckboxItem
                            checked={isMounted && autoprintLabels}
                            disabled={!isMounted}
                            onCheckedChange={setAutoprintLabels}
                        >
                            Autoprint on Creation
                        </DropdownMenuCheckboxItem>
                    </DropdownMenuGroup>
                </DropdownMenuContent>
            </DropdownMenu>
        </SidebarMenuItem>
    )
}