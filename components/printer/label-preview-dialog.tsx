'use client';

import React, {useEffect, useState} from 'react';
import {usePrinter} from '@/hooks/use-printer';
import type {LabelSize, LabelTemplate} from '@/lib/printer/types';
import {generateLabelSvg, LABEL_SIZE_LABELS} from '@/lib/printer/label-templates';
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
import {Alert02Icon, Loading03Icon, PrinterIcon, UsbIcon,} from '@hugeicons/core-free-icons';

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
    const [labelSize, setLabelSize] = useState<LabelSize>(template.supportedSizes[0] ?? 'small_50x20');
    const [copies, setCopies] = useState<number>(1);
    const [loading, setLoading] = useState<boolean>(false);
    const [previewState, setPreviewState] = useState<LabelPreviewState<T, Content> | null>(null);
    const selectedLabelSize = template.supportedSizes.includes(labelSize)
        ? labelSize
        : template.supportedSizes[0];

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
            <DialogContent className="sm:max-w-xl">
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
                        className="flex items-center justify-center rounded-none border bg-zinc-100 p-4 dark:bg-zinc-900/50 min-h-[160px] overflow-hidden">
                        {previewError ? (
                            <p className="text-sm text-destructive" role="alert">{previewError}</p>
                        ) : previewIsLoading ? (
                            <p className="text-sm text-muted-foreground" role="status">Loading label preview…</p>
                        ) : previewSvg ? (
                            <div
                                className="max-h-56 max-w-full shadow-md transition-all"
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
                                onChange={(e) => setLabelSize(e.target.value as LabelSize)}
                                className="flex h-9 w-full rounded-none border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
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

                    {!isConnected && (
                        <div
                            className="flex items-center gap-2 border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-400">
                            <HugeiconsIcon icon={!isSupported ? Alert02Icon : UsbIcon} className="size-4 shrink-0"/>
                            <span>
                {!isSupported
                    ? 'WebUSB is not supported in this browser. Connect in Chrome or Edge to print.'
                    : 'Printer is disconnected. Please connect a USB printer before printing.'}
              </span>
                        </div>
                    )}
                </div>

                <DialogFooter className="gap-2 sm:gap-0">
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
