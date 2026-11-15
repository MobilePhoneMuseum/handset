"use client"

import * as React from "react"

import {SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarMenu,} from "@/components/ui/sidebar"
import {PrinterStatusButton} from "@/components/printer/printer-status-button";
import {ConfigurationMenu} from "@/components/configuration-menu";

export function NavSecondary({
                                 ...props
                             }) {
    return (
        <SidebarGroup {...props}>
            <SidebarGroupLabel>Configuration</SidebarGroupLabel>
            <SidebarGroupContent>
                <SidebarMenu>
                    <PrinterStatusButton/>
                    <ConfigurationMenu/>
                </SidebarMenu>
            </SidebarGroupContent>
        </SidebarGroup>
    )
}
