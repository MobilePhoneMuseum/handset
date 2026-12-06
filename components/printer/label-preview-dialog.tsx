'use client';

import React, {useEffect, useState} from 'react';
import {usePrinter} from '@/hooks/use-printer';
import {useCurrentLabelSize} from '@/hooks/use-local-configuration';
import type {LabelSize, LabelTemplate} from '@/lib/printer/types';
import {generateLabelSvg, LABEL_SIZE_LABELS, selectSupportedLabelSize} from '@/lib/printer/label-templates';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {toast} from '@/components/ui/toast';
import {HugeiconsIcon} from '@hugeicons/react';
import {Alert02Icon, Loading03Icon, PrinterIcon,} from '@hugeicons/core-free-icons';
import {Alert, AlertDescription, AlertTitle} from "@/components/ui/alert";

interface LabelPreviewDialogProps<T, Content> {
    item: T | null;
    template: LabelTemplate<T, Content>;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

interface LabelPreviewState<T, Content> {
    item: T;
    template: LabelTemplate<T, Content>;
    labelSize?: LabelSize;
    svg: string;
    error: string | null;
    loading: boolean;
}

export function LabelPreviewDialog<T, Content>({
                                                   item,
                                                   template,
                                                   open,
                                                   onOpenChange,
                                               }: LabelPreviewDialogProps<T, Content>) {
    const {isConnected, isPrinting, isSupported, printLabel} = usePrinter();
    const configuredLabelSize = useCurrentLabelSize();
    // Overrides the configured label size for this print only; cleared whenever the dialog is reopened
    const [labelSizeOverride, setLabelSizeOverride] = useState<LabelSize | null>(null);
    const [wasOpen, setWasOpen] = useState(open);
    const [copies, setCopies] = useState<number>(1);
    const [loading, setLoading] = useState<boolean>(false);
    const [previewState, setPreviewState] = useState<LabelPreviewState<T, Content> | null>(null);
    if (open !== wasOpen) {
        setWasOpen(open);
        if (open) setLabelSizeOverride(null);
    }
    const selectedLabelSize = selectSupportedLabelSize(template, labelSizeOverride, configuredLabelSize);

    useEffect(() => {
        let isCurrent = true;
        if (open && item && selectedLabelSize) {
            const previewBase = {item, template, labelSize: selectedLabelSize, svg: '', error: null};
            generateLabelSvg(item, template, {labelSize: selectedLabelSize})
                .then((svg) => {
                    if (isCurrent) setPreviewState({...previewBase, svg, loading: false});
                })
                .catch((err: unknown) => {
                    if (isCurrent) {
                        setPreviewState({
                            ...previewBase,
                            error: err instanceof Error ? err.message : 'Failed to render label preview.',
                            loading: false,
                        });
                    }
                });
        }

        return () => {
            isCurrent = false;
        };
    }, [open, item, template, selectedLabelSize]);

    const previewMatches = previewState?.item === item
        && previewState.template === template
        && previewState.labelSize === selectedLabelSize;
    const previewIsLoading = Boolean(open && item && selectedLabelSize && (!previewMatches || previewState?.loading));
    const previewError = !selectedLabelSize
        ? 'This label template has no supported sizes.'
        : previewMatches ? previewState.error : null;
    const previewSvg = previewMatches ? previewState.svg : '';

    if (!item) return null;
    const displayName = template.displayName(item);

    const handlePrint = async () => {
        if (previewIsLoading || previewError || !selectedLabelSize) return;
        if (!isConnected) {
            toast.add({type: 'error', description: 'Printer is not connected. Please connect via printer settings.'});
            return;
        }

        setLoading(true);
        try {
            const ok = await printLabel(item, template, {
                labelSize: selectedLabelSize,
                copies,
            });
            if (ok) {
                toast.add({
                        type: 'success',
                        description: `Printed label for ${displayName}`
                    }
                );
                onOpenChange(false);
            } else {
                toast.add({type: 'error', description: 'Printing failed. Please check printer connection.'});
            }
        } catch {
            toast.add({type: 'error', description: 'An error occurred while printing.'});
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <HugeiconsIcon icon={PrinterIcon} className="size-5"/>
                        Label Preview & Print
                    </DialogTitle>
                    <DialogDescription>
                        Preview label layout and adjust print parameters for{' '}
                        <span className="font-medium text-foreground">{displayName}</span>
                        .
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-2">
                    {/* Label SVG Preview */}
                    <div
                        className="flex items-center justify-center rounded-none border bg-zinc-100 p-4 dark:bg-zinc-900/50 min-h-28 sm:min-h-[160px] overflow-hidden">
                        {previewError ? (
                            <p className="text-sm text-destructive" role="alert">{previewError}</p>
                        ) : previewIsLoading ? (
                            <p className="text-sm text-muted-foreground" role="status">Loading label preview…</p>
                        ) : previewSvg ? (
                            <div
                                className="max-h-40 sm:max-h-56 max-w-full shadow-md transition-all"
                                dangerouslySetInnerHTML={{__html: previewSvg}}
                            />
                        ) : null}
                    </div>

                    {/* Configuration controls */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="label-size" className="text-xs">
                                Label Size
                            </Label>
                            <select
                                id="label-size"
                                value={selectedLabelSize}
                                onChange={(e) => setLabelSizeOverride(e.target.value as LabelSize)}
                                className="flex h-9 w-full rounded-none border border-input bg-transparent px-3 py-1 text-base md:text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                            >
                                {template.supportedSizes.map((size) => (
                                    <option key={size} value={size}>{LABEL_SIZE_LABELS[size]}</option>
                                ))}
                            </select>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="copies-count" className="text-xs">
                                Number of Copies
                            </Label>
                            <Input
                                id="copies-count"
                                type="number"
                                min={1}
                                max={50}
                                value={copies}
                                onChange={(e) => setCopies(Math.max(1, parseInt(e.target.value) || 1))}
                                className="h-9"
                            />
                        </div>
                    </div>

                    {selectedLabelSize && selectedLabelSize !== configuredLabelSize && (
                        <Alert className="bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-400">
                            <HugeiconsIcon icon={Alert02Icon} className="size-4 shrink-0"/>
                            <AlertTitle>Label Size Override</AlertTitle>
                            <AlertDescription>
                                The printer is configured for {LABEL_SIZE_LABELS[configuredLabelSize]} labels -
                                ensure <b>{LABEL_SIZE_LABELS[selectedLabelSize]}</b> labels are loaded before printing.
                            </AlertDescription>
                        </Alert>
                    )}

                    {!isConnected && (
                        <Alert className="bg-red-500/10 p-2.5 text-xs text-red-700 dark:text-red-400">
                            <HugeiconsIcon icon={Alert02Icon} className="size-4 shrink-0"/>
                            <AlertTitle>Printer Not Available</AlertTitle>
                            <AlertDescription>
                                {!isSupported
                                    ? 'This browser cannot reach a printer. Use Chrome or Edge, or install Zebra Browser Print.'
                                    : 'No printer is connected.'}
                            </AlertDescription>
                        </Alert>
                    )}
                </div>

                <DialogFooter className="gap-2">
                    <Button
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                        disabled={loading || isPrinting}
                    >
                        Cancel
                    </Button>
                    <Button
                        onClick={handlePrint}
                        disabled={!isConnected || loading || isPrinting || previewIsLoading || !!previewError || !selectedLabelSize}
                        className="gap-1.5"
                    >
                        {loading || isPrinting || previewIsLoading ? (
                            <HugeiconsIcon icon={Loading03Icon} className="size-4 animate-spin"/>
                        ) : (
                            <HugeiconsIcon icon={PrinterIcon} className="size-4"/>
                        )}
                        Print {copies > 1 ? `(${copies} copies)` : ''}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
