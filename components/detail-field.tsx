import React from 'react';

export function DetailField({
                                label,
                                className,
                                children,
                            }: {
    label: string;
    className?: string;
    children: React.ReactNode;
}) {
    return (
        <div className={className}>
            <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
            <dd className="mt-1 min-w-0 wrap-anywhere">{children}</dd>
        </div>
    );
}
