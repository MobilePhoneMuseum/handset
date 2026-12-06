'use client';

import React from 'react';
import {HugeiconsIcon} from '@hugeicons/react';
import {Alert02Icon, Loading03Icon, RefreshIcon} from '@hugeicons/core-free-icons';
import {Alert, AlertDescription, AlertTitle} from '@/components/ui/alert';
import {Button} from '@/components/ui/button';
import {isPermissionError} from '@/lib/product-location-errors';
import {cn} from '@/lib/utils';

function isNetworkError(error: unknown): boolean {
    if (error instanceof TypeError) return true;
    if (!(error instanceof Error)) return false;
    return /failed to fetch|load failed|network/i.test(error.message) || error.name === 'ServerError';
}

/** Plain-language explanation of a failed query; the technical message stays behind "Details". */
export function describeQueryError(error: unknown): string {
    if (isPermissionError(error)) {
        return 'You do not have permission to view this. Log in with another account or contact an administrator.';
    }
    if (isNetworkError(error)) return 'The archive could not be reached. Check your connection and try again.';
    return 'Something went wrong. Try again, or contact an administrator if it keeps happening.';
}

/** Shown in place of (or above) content whose query failed. */
export function QueryError({subject, error, onRetry, className}: {
    /** What failed to load, e.g. "products" or "this asset". */
    subject: string;
    error: unknown;
    onRetry?: () => Promise<unknown> | void;
    className?: string;
}) {
    const [retrying, setRetrying] = React.useState(false);
    const message = error instanceof Error ? error.message : '';

    const retry = async () => {
        if (!onRetry) return;
        setRetrying(true);
        try {
            await onRetry();
        } catch {
            // The query's own error state shows the failure.
        } finally {
            setRetrying(false);
        }
    };

    return (
        <Alert variant="destructive" className={className}>
            <HugeiconsIcon icon={Alert02Icon} aria-hidden="true"/>
            <AlertTitle>Unable to load {subject}</AlertTitle>
            <AlertDescription className="space-y-3">
                <p>{describeQueryError(error)}</p>
                <div className={cn('flex flex-wrap items-center gap-3', !onRetry && !message && 'hidden')}>
                    {onRetry && (
                        <Button type="button" variant="outline" size="sm" onClick={retry} disabled={retrying}>
                            <HugeiconsIcon icon={retrying ? Loading03Icon : RefreshIcon} data-icon="inline-start"
                                           className={retrying ? 'animate-spin' : undefined}/>
                            {retrying ? 'Retrying...' : 'Retry'}
                        </Button>
                    )}
                    {message && (
                        <details className="text-xs text-muted-foreground">
                            <summary className="cursor-pointer">Details</summary>
                            <p className="mt-1 font-mono wrap-anywhere">{message}</p>
                        </details>
                    )}
                </div>
            </AlertDescription>
        </Alert>
    );
}
