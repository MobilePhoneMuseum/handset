import {Empty, EmptyDescription, EmptyHeader, EmptyTitle} from '@/components/ui/empty';

/** Shown by DataTable, in either layout, when a page has no rows. */
export function DataTableEmpty() {
    return (
        <Empty className="py-8">
            <EmptyHeader>
                <EmptyTitle>No results</EmptyTitle>
                <EmptyDescription>Try a different search or filter.</EmptyDescription>
            </EmptyHeader>
        </Empty>
    );
}
