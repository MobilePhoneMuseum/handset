'use client';

import React from "react";
import Link from "next/link";
import {HugeiconsIcon} from "@hugeicons/react";
import {Alert02Icon, Home01Icon, RefreshIcon} from "@hugeicons/core-free-icons";
import {Button} from "@/components/ui/button";
import {Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia} from "@/components/ui/empty";

// Catches rendering errors in any page, inside the root layout, so the sidebar and header stay usable.
export default function ErrorPage({error, retry}: { error: unknown; retry: () => void }) {
    React.useEffect(() => {
        console.error(error);
    }, [error]);

    const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;

    return (
        <Empty>
            <title>Something Went Wrong</title>
            <EmptyHeader>
                <EmptyMedia variant="icon" className="text-destructive">
                    <HugeiconsIcon icon={Alert02Icon}/>
                </EmptyMedia>
                <h1 className="font-heading text-lg font-semibold tracking-wider uppercase">Something went wrong</h1>
                <EmptyDescription>
                    This page hit an unexpected problem. Try again, or contact an administrator if it keeps happening.
                </EmptyDescription>
                {digest && <p className="font-mono text-xs text-muted-foreground">Reference: {digest}</p>}
            </EmptyHeader>
            <EmptyContent className="flex-row flex-wrap justify-center">
                <Button type="button" onClick={() => retry()}>
                    <HugeiconsIcon icon={RefreshIcon} data-icon="inline-start"/>
                    Try Again
                </Button>
                <Button variant="outline" nativeButton={false} render={<Link href="/"/>}>
                    <HugeiconsIcon icon={Home01Icon} data-icon="inline-start"/>
                    Home
                </Button>
            </EmptyContent>
        </Empty>
    );
}
