'use client';

import React, {useEffect, useRef, useState} from 'react';
import {Button} from '@/components/ui/button';
import {Field, FieldError, FieldLabel} from '@/components/ui/field';
import {Input} from '@/components/ui/input';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {shortUrlHost} from '@/lib/location-slug';
import {parseScanCode, type ScanCode, ScanCodeError} from '@/lib/scan-code';
import {HugeiconsIcon} from '@hugeicons/react';
import {Loading03Icon} from '@hugeicons/core-free-icons';

export type ScanAction = {
    code: string;
    action: string;
    available: boolean;
};

type ScanActionBarProps = {
    inputId: string;
    inputRef: React.RefObject<HTMLInputElement | null>;
    label: string;
    actions: ScanAction[];
    /** A scan is being processed: further scans are queued, and handed to `onScan` in order once it clears. */
    pending: boolean;
    /** Holds queued scans without showing progress, e.g. while a dialog opened by a scan awaits an answer. */
    paused?: boolean;
    error: string | null;
    onErrorChange: (error: string | null) => void;
    onScan: (code: ScanCode) => void | Promise<void>;
};

/**
 * Sticky scan input shared by Quick Scan and Audit: parses what is scanned and hands valid codes to `onScan`.
 *
 * The input stays enabled and focused while a scan is pending, so a barcode scanner's next scan is not typed into the
 * page and lost. Codes scanned meanwhile are queued and handed to `onScan` one at a time, first in first out, once
 * neither `pending` nor `paused` is set. Each queued scan waits for a render after the one before it, so `onScan`
 * always sees the state the previous scan left behind.
 */
export function ScanActionBar({
                                  inputId,
                                  inputRef,
                                  label,
                                  actions,
                                  pending,
                                  paused = false,
                                  error,
                                  onErrorChange,
                                  onScan,
                              }: ScanActionBarProps) {
    const [scanValue, setScanValue] = useState('');
    // Scans waiting for `onScan`, oldest first. Bumping the version renders again so the next one can be handed over.
    const queue = useRef<ScanCode[]>([]);
    const [queueVersion, setQueueVersion] = useState(0);
    const descriptionId = `${inputId}-description`;
    const errorId = `${inputId}-error`;

    const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        let code: ScanCode;
        try {
            code = parseScanCode(scanValue, shortUrlHost);
        } catch (parseError: unknown) {
            onErrorChange(parseError instanceof ScanCodeError ? parseError.message : 'That code could not be read.');
            setScanValue('');
            inputRef.current?.focus();
            return;
        }

        setScanValue('');
        onErrorChange(null);
        queue.current.push(code);
        setQueueVersion((version) => version + 1);
    };

    // Hands the oldest queued scan over once the previous one, and any dialog it opened, has finished.
    useEffect(() => {
        const next = pending || paused ? undefined : queue.current.shift();
        if (!next) return;
        // Render again once it settles, even if `onScan` changed nothing, so any later scan is not left waiting.
        void Promise.resolve(onScan(next)).finally(() => setQueueVersion((version) => version + 1));
    }, [pending, paused, onScan, queueVersion]);

    return (
        // Action bar: sits at the bottom of the window, and stays there when the content scrolls.
        <div
            className="sticky bottom-0 z-10 -mx-2 -mb-4 mt-auto border-t bg-background/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80 md:-mb-6">
            <form onSubmit={handleSubmit} className="mx-auto w-full max-w-4xl">
                <Field data-invalid={Boolean(error)}>
                    <FieldLabel htmlFor={inputId}>{label}</FieldLabel>
                    <div className="flex gap-2">
                        <Tooltip>
                            <TooltipTrigger className="flex-1">
                                <Input
                                    ref={inputRef}
                                    id={inputId}
                                    value={scanValue}
                                    onChange={(event) => {
                                        setScanValue(event.target.value);
                                        onErrorChange(null);
                                    }}
                                    onFocus={(event) => event.target.select()}
                                    placeholder={`${shortUrlHost}/* or IMEI/Serial`}
                                    className="font-mono"
                                    autoComplete="off"
                                    aria-busy={pending}
                                    aria-invalid={Boolean(error)}
                                    aria-describedby={error ? `${descriptionId} ${errorId}` : descriptionId}
                                    autoFocus
                                />
                            </TooltipTrigger>
                            <TooltipContent side="top">
                                <p>Tip: You can use a barcode scanner here!</p>
                            </TooltipContent>
                        </Tooltip>
                        {/* Not disabled while pending: a disabled default button would stop Enter submitting the form. */}
                        <Button type="submit">
                            {pending &&
                                <HugeiconsIcon icon={Loading03Icon} data-icon="inline-start"
                                               className="animate-spin"/>}
                            {pending ? 'Scanning...' : 'Go'}
                        </Button>
                    </div>
                    {error
                        ? <FieldError id={errorId} role="alert">{error}</FieldError>
                        : null}
                    <div id={descriptionId} className="text-xs text-muted-foreground">
                        <p id={`${descriptionId}-heading`} className="font-medium">Scan Actions</p>
                        <ul aria-labelledby={`${descriptionId}-heading`}
                            className="mt-1 flex flex-wrap gap-x-6 gap-y-1">
                            {actions.map(({code, action, available}) => (
                                <li key={code} className={available ? undefined : 'opacity-60'}>
                                    <code className="font-mono text-foreground">{code}</code>
                                    <span aria-hidden="true"> → </span>
                                    <span className="sr-only">: </span>
                                    {action}
                                </li>
                            ))}
                        </ul>
                    </div>
                </Field>
            </form>
        </div>
    );
}
