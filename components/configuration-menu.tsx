"use client"

import {useSyncExternalStore} from "react"
import {HugeiconsIcon} from "@hugeicons/react"
import {SlidersHorizontalIcon} from "@hugeicons/core-free-icons"
import {SidebarMenuButton, SidebarMenuItem} from "@/components/ui/sidebar"
import {useLabelAutoprint} from "@/hooks/use-local-configuration"
import {
    Drawer,
    DrawerClose,
    DrawerContent,
    DrawerDescription,
    DrawerFooter,
    DrawerHeader,
    DrawerTitle,
    DrawerTrigger
} from "@/components/ui/drawer";
import {Button} from "@/components/ui/button";
import {
    Field,
    FieldContent,
    FieldDescription,
    FieldGroup,
    FieldLabel,
    FieldLegend,
    FieldSeparator,
    FieldSet,
    FieldTitle
} from "@/components/ui/field";
import {Switch} from "@/components/ui/switch";
import {LabelSizeField} from "@/components/printer/label-size-field";

const subscribeToMount = () => () => {
}
const getMountedSnapshot = () => true
const getServerSnapshot = () => false

export function ConfigurationMenu() {
    const isMounted = useSyncExternalStore(subscribeToMount, getMountedSnapshot, getServerSnapshot)
    const [autoprintLabels, setAutoprintLabels] = useLabelAutoprint()

    return (
        <SidebarMenuItem>
            <Drawer swipeDirection="left">
                <DrawerTrigger render={<SidebarMenuButton/>}><HugeiconsIcon
                    icon={SlidersHorizontalIcon}
                    className="size-4"/>
                    <span>Configure Handset...</span></DrawerTrigger>
                <DrawerContent>
                    <DrawerHeader>
                        <DrawerTitle>Handset Configuration</DrawerTitle>
                        <DrawerDescription>This configuration is local to this browser.</DrawerDescription>
                    </DrawerHeader>
                    <div className="p-4">
                        <FieldGroup className="mx-auto">
                            <FieldSet>
                                <FieldLegend variant="label">
                                    Label Printing
                                </FieldLegend>
                                <FieldGroup>
                                    <FieldLabel htmlFor="label-autoprint">
                                        <Field orientation="horizontal">
                                            <FieldContent>
                                                <FieldTitle>
                                                    Autoprint on Creation
                                                </FieldTitle>
                                                <FieldDescription>
                                                    Automatically prints the default number of labels when creating a
                                                    new Object.
                                                </FieldDescription>
                                            </FieldContent>
                                            <Switch
                                                id="label-autoprint"
                                                name="label-autoprint"
                                                checked={isMounted && autoprintLabels}
                                                disabled={!isMounted}
                                                onCheckedChange={setAutoprintLabels}
                                            />
                                        </Field>
                                    </FieldLabel>
                                    <LabelSizeField/>
                                </FieldGroup>
                            </FieldSet>
                            <FieldSeparator/>
                        </FieldGroup>
                    </div>
                    <DrawerFooter>
                        <DrawerClose render={<Button variant="outline"/>}>Close</DrawerClose>
                    </DrawerFooter>
                </DrawerContent>
            </Drawer>
        </SidebarMenuItem>
    )
}