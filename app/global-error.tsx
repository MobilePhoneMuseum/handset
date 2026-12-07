'use client';

import "./globals.css";

// Replaces the root layout when it fails, so it brings its own document and can't rely on providers or fonts.
export default function GlobalError({retry}: { error: unknown; retry: () => void }) {
    return (
        <html lang="en">
        <body className="flex min-h-svh items-center justify-center bg-background p-6 font-sans text-foreground">
        <title>Something Went Wrong</title>
        <main className="max-w-sm space-y-4 text-center">
            <h1 className="text-lg font-semibold">Something went wrong</h1>
            <p className="text-sm text-muted-foreground">
                Handset could not start. Try again, or contact an administrator if it keeps happening.
            </p>
            <button
                type="button"
                onClick={() => retry()}
                className="inline-flex h-9 items-center bg-primary px-4 text-sm font-medium text-primary-foreground"
            >
                Try Again
            </button>
        </main>
        </body>
        </html>
    );
}
