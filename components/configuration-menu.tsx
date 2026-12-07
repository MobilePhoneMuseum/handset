"use client"

import {useSyncExternalStore} from "react"
import {HugeiconsIcon} from "@hugeicons/react"
import {SlidersHorizontalIcon} from "@hugeicons/core-free-icons"
import {SidebarMenuButton, SidebarMenuItem} from "@/components/ui/sidebar"
import {useAuditMarkImeiScans, useLabelAutoprint, useScanSound, useScanVibration} from "@/hooks/use-local-configuration"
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
import {giveScanFeedback} from "@/lib/scan-feedback"
import {LabelSizeField} from "@/components/printer/label-size-field";
import {ThemeField} from "@/components/theme-field";

const subscribeToMount = () => () => {
}
const getMountedSnapshot = () => true
const getServerSnapshot = () => false

export function ConfigurationMenu() {
    const isMounted = useSyncExternalStore(subscribeToMount, getMountedSnapshot, getServerSnapshot)
    const [autoprintLabels, setAutoprintLabels] = useLabelAutoprint()
    const [markImeiScans, setMarkImeiScans] = useAuditMarkImeiScans()
    const [scanVibration, setScanVibration] = useScanVibration()
    const [scanSound, setScanSound] = useScanSound()

    return (
        <SidebarMenuItem>
            <Drawer swipeDirection="left">
                <DrawerTrigger render={<SidebarMenuButton tooltip="Configure Handset"/>}><HugeiconsIcon
                    icon={SlidersHorizontalIcon}
                    className="size-4"/>
                    <span>Configure Handset...</span></DrawerTrigger>
                <DrawerContent>
                    <DrawerHeader>
                        <DrawerTitle>Handset Configuration</DrawerTitle>
                        <DrawerDescription>This configuration is local to this browser.</DrawerDescription>
                    </DrawerHeader>
                    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
                        <FieldGroup className="mx-auto">
                            <FieldSet>
                                <FieldLegend variant="label">
                                    Appearance
                                </FieldLegend>
                                <FieldGroup>
                                    <ThemeField/>
                                </FieldGroup>
                            </FieldSet>
                            <FieldSeparator/>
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
                            <FieldSet>
                                <FieldLegend variant="label">
                                    Scanning
                                </FieldLegend>
                                <FieldGroup>
                                    <FieldLabel htmlFor="scan-vibration">
                                        <Field orientation="horizontal">
                                            <FieldContent>
                                                <FieldTitle>
                                                    Vibrate on Scan
                                                </FieldTitle>
                                                <FieldDescription>
                                                    Quick Scan and Audit Mode vibrate once for a successful scan and
                                                    twice for one that needs attention, with a longer buzz for errors.
                                                    Not every device can vibrate.
                                                </FieldDescription>
                                            </FieldContent>
                                            <Switch
                                                id="scan-vibration"
                                                name="scan-vibration"
                                                checked={isMounted && scanVibration}
                                                disabled={!isMounted}
                                                onCheckedChange={(checked) => {
                                                    setScanVibration(checked)
                                                    // Preview the vibration where the device supports it.
                                                    if (checked) giveScanFeedback('success', {
                                                        vibration: true,
                                                        sound: false
                                                    })
                                                }}
                                            />
                                        </Field>
                                    </FieldLabel>
                                    <FieldLabel htmlFor="scan-sound">
                                        <Field orientation="horizontal">
                                            <FieldContent>
                                                <FieldTitle>
                                                    Beep on Scan
                                                </FieldTitle>
                                                <FieldDescription>
                                                    Plays a short high beep for a successful scan and a low tone for
                                                    errors.
                                                </FieldDescription>
                                            </FieldContent>
                                            <Switch
                                                id="scan-sound"
                                                name="scan-sound"
                                                checked={isMounted && scanSound}
                                                disabled={!isMounted}
                                                onCheckedChange={(checked) => {
                                                    setScanSound(checked)
                                                    // Preview the beep; the toggle is a user gesture, so audio is allowed.
                                                    if (checked) giveScanFeedback('success', {
                                                        vibration: false,
                                                        sound: true
                                                    })
                                                }}
                                            />
                                        </Field>
                                    </FieldLabel>
                                </FieldGroup>
                            </FieldSet>
                            <FieldSeparator/>
                            <FieldSet>
                                <FieldLegend variant="label">
                                    Audit Mode
                                </FieldLegend>
                                <FieldGroup>
                                    <FieldLabel htmlFor="audit-mark-imei-scans">
                                        <Field orientation="horizontal">
                                            <FieldContent>
                                                <FieldTitle>
                                                    Mark IMEI Scans for Label Printing
                                                </FieldTitle>
                                                <FieldDescription>
                                                    Scanning any IMEI or Serial in Audit Mode will automatically mark
                                                    the entry for batch label printing
                                                </FieldDescription>
                                            </FieldContent>
                                            <Switch
                                                id="audit-mark-imei-scans"
                                                name="audit-mark-imei-scans"
                                                checked={isMounted && markImeiScans}
                                                disabled={!isMounted}
                                                onCheckedChange={setMarkImeiScans}
                                            />
                                        </Field>
                                    </FieldLabel>
                                </FieldGroup>
                            </FieldSet>
                        </FieldGroup>
                    </div>
                    <DrawerFooter className="pb-[calc(1rem+env(safe-area-inset-bottom))]">
                        <DrawerClose render={<Button variant="outline"/>}>Close</DrawerClose>
                    </DrawerFooter>
                </DrawerContent>
            </Drawer>
        </SidebarMenuItem>
    )
}