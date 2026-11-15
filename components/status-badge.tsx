import type {ReactNode} from 'react';
import {HugeiconsIcon} from '@hugeicons/react';
import {Journal, RecycleIcon, RocketIcon} from '@hugeicons/core-free-icons';
import {Badge} from '@/components/ui/badge';

const statusPresentation = {
    deleted: {variant: 'destructive', icon: RecycleIcon},
    draft: {variant: 'secondary', icon: Journal},
    published: {variant: 'default', icon: RocketIcon},
} as const;

export function StatusBadge({
                                status,
                                label,
                                plain = false,
                            }: {
    status?: string | null;
    label?: ReactNode;
    plain?: boolean;
}) {
    const presentation = plain || !status
        ? undefined
        : statusPresentation[status as keyof typeof statusPresentation];

    return (
        <Badge variant={presentation?.variant}>
            {presentation?.icon && <HugeiconsIcon icon={presentation.icon}/>}
            {label ?? status}
        </Badge>
    );
}