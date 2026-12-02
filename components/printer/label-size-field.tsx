"use client"

import {useId, useSyncExternalStore} from "react"
import {useLabelSize} from "@/hooks/use-local-configuration"
import {LABEL_SIZE_LABELS} from "@/lib/printer/label-templates"
import {LABEL_SIZES, type LabelSize} from "@/lib/printer/types"
import {Field, FieldContent, FieldDescription, FieldLabel, FieldTitle} from "@/components/ui/field";
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from "@/components/ui/select";

const subscribeToMount = () => () => {
}
const getMountedSnapshot = () => true
const getServerSnapshot = () => false

const LABEL_SIZE_OPTIONS = LABEL_SIZES.map((size) => ({value: size, label: LABEL_SIZE_LABELS[size]}))

/** Selects the browser-local size of label loaded in the printer. */
export function LabelSizeField() {
    const isMounted = useSyncExternalStore(subscribeToMount, getMountedSnapshot, getServerSnapshot)
    const [labelSize, setLabelSize] = useLabelSize()
    const labelSizeId = useId()

    return (
        <FieldLabel htmlFor={labelSizeId}>
            <Field>
                <FieldContent>
                    <FieldTitle>Loaded Labels</FieldTitle>
                    <FieldDescription>
                        The size of label loaded in the printer - can be overridden for single prints from the label
                        preview
                    </FieldDescription>
                </FieldContent>
                <Select
                    value={isMounted ? labelSize : null}
                    items={LABEL_SIZE_OPTIONS}
                    disabled={!isMounted}
                    onValueChange={(value) => {
                        if (value) setLabelSize(value as LabelSize)
                    }}
                >
                    <SelectTrigger id={labelSizeId} className="w-full">
                        <SelectValue/>
                    </SelectTrigger>
                    <SelectContent>
                        {LABEL_SIZE_OPTIONS.map(({value, label}) => (
                            <SelectItem key={value} value={value}>{label}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </Field>
        </FieldLabel>
    )
}
