import React from 'react';
import {Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle} from '@/components/ui/empty';

export interface DataTableEmptyProps {
    title?: string;
    description?: React.ReactNode;
    /** E.g. a link to create the first item. */
    action?: React.ReactNode;
}

/**
 * Shown by DataTable, in either layout, when a page has no rows. The default suits searchable lists; tables without a
 * search or filter should say what is missing instead (pass `empty` to DataTable).
 */
export function DataTableEmpty({
                                   title = 'No results',
                                   description = 'Try a different search or filter.',
                                   action,
                               }: DataTableEmptyProps) {
    return (
        <Empty className="py-8">
            <EmptyHeader>
                <EmptyTitle>{title}</EmptyTitle>
                {description && <EmptyDescription>{description}</EmptyDescription>}
            </EmptyHeader>
            {action && <EmptyContent>{action}</EmptyContent>}
        </Empty>
    );
}
