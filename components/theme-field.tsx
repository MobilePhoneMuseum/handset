"use client"

import {useId, useSyncExternalStore} from "react"
import {useTheme} from "next-themes"
import {HugeiconsIcon} from "@hugeicons/react"
import {ComputerIcon, Moon02Icon, Sun03Icon} from "@hugeicons/core-free-icons"
import {Field, FieldContent, FieldDescription, FieldTitle} from "@/components/ui/field";
import {ToggleGroup, ToggleGroupItem} from "@/components/ui/toggle-group";

const subscribeToMount = () => () => {
}
const getMountedSnapshot = () => true
const getServerSnapshot = () => false

const THEME_OPTIONS = [
    {value: "light", label: "Day", icon: Sun03Icon},
    {value: "dark", label: "Night", icon: Moon02Icon},
    {value: "system", label: "System", icon: ComputerIcon},
] as const

/** Switches the browser-local colour theme between day, night, and following the system. */
export function ThemeField() {
    const isMounted = useSyncExternalStore(subscribeToMount, getMountedSnapshot, getServerSnapshot)
    const {theme, setTheme} = useTheme()
    const titleId = useId()

    return (
        <Field>
            <FieldContent>
                <FieldTitle id={titleId}>Theme</FieldTitle>
                <FieldDescription>
                    Use day or night mode, or follow this device&apos;s system setting
                </FieldDescription>
            </FieldContent>
            <ToggleGroup
                aria-labelledby={titleId}
                multiple={false}
                value={isMounted && theme ? [theme] : []}
                disabled={!isMounted}
                variant="outline"
                size="sm"
                spacing={0}
                className="w-full"
                onValueChange={(selection) => {
                    const nextTheme = selection[0]
                    if (nextTheme) setTheme(nextTheme)
                }}
            >
                {THEME_OPTIONS.map(({value, label, icon}) => (
                    <ToggleGroupItem key={value} value={value} className="flex-1">
                        <HugeiconsIcon icon={icon} data-icon="inline-start"/>
                        {label}
                    </ToggleGroupItem>
                ))}
            </ToggleGroup>
        </Field>
    )
}
