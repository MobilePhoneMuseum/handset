'use client';

import React from 'react';
import Link from 'next/link';
import {useApolloClient} from '@apollo/client/react';
import {LocationRowActions} from './columns';
import {Alert, AlertDescription, AlertTitle} from '@/components/ui/alert';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Empty, EmptyDescription, EmptyHeader, EmptyTitle} from '@/components/ui/empty';
import {Skeleton} from '@/components/ui/skeleton';
import {Spinner} from '@/components/ui/spinner';
import {
    buildLocationFilterVariables,
    LOCATION_LIST_QUERY,
    type LocationId,
    type LocationRow,
} from './location-queries';

const PAGE_SIZE = 20;

type LocationParentId = LocationId | null;

type LocationBranch = {
    rows: LocationRow[];
    total: number | null;
    nextPage: number;
    expanded: boolean;
    loading: boolean;
    error: string | null;
    loaded: boolean;
    hasMore: boolean;
};

function createBranch(expanded = false): LocationBranch {
    return {
        rows: [],
        total: null,
        nextPage: 1,
        expanded,
        loading: false,
        error: null,
        loaded: false,
        hasMore: false,
    };
}

function mergeLocationRows(existing: LocationRow[], incoming: LocationRow[]): LocationRow[] {
    const rowsById = new Map(existing.map((row) => [row.id, row]));
    incoming.forEach((row) => rowsById.set(row.id, row));

    return [...rowsById.values()].sort((first, second) => {
        const nameOrder = (first.name ?? '').localeCompare(second.name ?? '');
        return nameOrder || first.id.localeCompare(second.id);
    });
}

function branchDomId(parentId: LocationParentId): string {
    return parentId === null ? 'location-tree-roots' : `location-tree-${encodeURIComponent(parentId)}`;
}

function getErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : 'Unknown error';
}

export function LocationTree({active = true}: { active?: boolean } = {}) {
    const client = useApolloClient();
    const [branches, setBranches] = React.useState<Map<LocationParentId, LocationBranch>>(
        () => new Map([[null, createBranch(true)]]),
    );
    const branchesRef = React.useRef(branches);
    const pendingRequests = React.useRef(new Set<string>());
    branchesRef.current = branches;

    const updateBranch = React.useCallback((parentId: LocationParentId, update: (branch: LocationBranch) => LocationBranch) => {
        const nextBranches = new Map(branchesRef.current);
        const currentBranch = nextBranches.get(parentId) ?? createBranch(parentId === null);
        nextBranches.set(parentId, update(currentBranch));
        branchesRef.current = nextBranches;
        setBranches(nextBranches);
    }, []);

    const loadBranchPage = React.useCallback(async (parentId: LocationParentId, page: number) => {
        const requestKey = JSON.stringify([parentId, page]);
        if (pendingRequests.current.has(requestKey)) return;
        pendingRequests.current.add(requestKey);

        updateBranch(parentId, (branch) => ({...branch, loading: true, error: null}));

        try {
            const result = await client.query({
                query: LOCATION_LIST_QUERY,
                variables: {
                    limit: PAGE_SIZE,
                    page,
                    filter: buildLocationFilterVariables(parentId, '', 'all'),
                    sort: ['name', 'id'],
                },
                fetchPolicy: 'cache-first',
            });
            const receivedRows = result.data?.archive_location ?? [];

            updateBranch(parentId, (branch) => {
                const rows = mergeLocationRows(branch.rows, receivedRows);
                const total = result.data?.archive_location_aggregated?.[0]?.count?.id ?? branch.total;

                return {
                    ...branch,
                    rows,
                    total,
                    nextPage: page + 1,
                    expanded: parentId === null ? true : branch.expanded,
                    loading: false,
                    error: null,
                    loaded: true,
                    hasMore: receivedRows.length > 0
                        && rows.length > branch.rows.length
                        && (total === null || rows.length < total),
                };
            });
        } catch (error) {
            updateBranch(parentId, (branch) => ({
                ...branch,
                loading: false,
                error: getErrorMessage(error),
            }));
        } finally {
            pendingRequests.current.delete(requestKey);
        }
    }, [client, updateBranch]);

    React.useEffect(() => {
        if (!active) return;
        const rootBranch = branchesRef.current.get(null);
        if (!rootBranch?.loaded && !rootBranch?.loading) {
            void loadBranchPage(null, rootBranch?.nextPage ?? 1);
        }
    }, [active, loadBranchPage]);

    const toggleBranch = React.useCallback((parentId: LocationId) => {
        const currentBranch = branchesRef.current.get(parentId) ?? createBranch();
        const expanded = !currentBranch.expanded;
        updateBranch(parentId, (branch) => ({...branch, expanded}));

        if (expanded && !currentBranch.loaded && !currentBranch.loading) {
            void loadBranchPage(parentId, currentBranch.nextPage);
        }
    }, [loadBranchPage, updateBranch]);

    const renderBranchRows = (
        parentId: LocationParentId,
        ancestorIds: LocationId[],
        parentName: string,
    ): React.ReactNode => {
        const branch = branches.get(parentId);
        if (!branch) return null;

        return (
            <>
                {branch.rows.map((location) => {
                    const isCycle = ancestorIds.includes(location.id);
                    const childBranch = branches.get(location.id);
                    const locationName = location.name || 'Unnamed location';
                    const hasNoChildren = childBranch?.loaded && childBranch.rows.length === 0;
                    const childBranchId = branchDomId(location.id);

                    return (
                        <li key={location.id}>
                            <div className="flex flex-wrap items-center gap-2">
                                {isCycle ? (
                                    <span role="alert" className="text-sm text-destructive">
                                        Repeated location detected; expansion stopped.
                                    </span>
                                ) : !hasNoChildren && (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon-xs"
                                        className="shrink-0"
                                        aria-label={`${childBranch?.expanded ? 'Collapse' : 'Expand'} ${locationName}`}
                                        aria-expanded={childBranch?.expanded ?? false}
                                        aria-controls={childBranchId}
                                        onClick={() => toggleBranch(location.id)}
                                    >
                                        <span aria-hidden="true">{childBranch?.expanded ? '−' : '+'}</span>
                                    </Button>
                                )}
                                <Link href={`/location/${encodeURIComponent(location.id)}`}>
                                    {locationName}
                                </Link>
                                {location.status && (
                                    <Badge variant={location.status === 'deleted' ? 'destructive' : 'secondary'}>
                                        {location.status}
                                    </Badge>
                                )}
                                <LocationRowActions location={location}/>
                            </div>
                            {!isCycle && hasNoChildren && (
                                <Empty className="ml-8 gap-1 border-0 p-3 text-left">
                                    <EmptyHeader className="items-start gap-1">
                                        <EmptyTitle>No contained locations</EmptyTitle>
                                        <EmptyDescription>
                                            No locations are assigned to {locationName}.
                                        </EmptyDescription>
                                    </EmptyHeader>
                                </Empty>
                            )}
                            {!isCycle && !hasNoChildren && (
                                <ul
                                    id={childBranchId}
                                    hidden={!childBranch?.expanded}
                                    aria-busy={childBranch?.loading ?? false}
                                    className="ml-6 flex flex-col gap-2 border-l pl-4"
                                >
                                    {childBranch && renderBranchRows(
                                        location.id,
                                        [...ancestorIds, location.id],
                                        locationName,
                                    )}
                                </ul>
                            )}
                        </li>
                    );
                })}
                {branch.loading && (
                    <li role="status" aria-label={`Loading ${parentName}`}>
                        {branch.rows.length === 0 ? (
                            <div className="flex items-center gap-2">
                                <Skeleton className="size-7"/>
                                <Skeleton className="h-4 w-40"/>
                                <span className="sr-only">Loading {parentName}...</span>
                            </div>
                        ) : (
                            <span className="sr-only">Loading more locations within {parentName}...</span>
                        )}
                    </li>
                )}
                {branch.error && (
                    <li>
                        <Alert
                            variant="destructive"
                            className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                        >
                            <div className="flex flex-col gap-1">
                                <AlertTitle>Unable to load {parentName}</AlertTitle>
                                <AlertDescription>{branch.error}</AlertDescription>
                            </div>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={branch.loading}
                                onClick={() => void loadBranchPage(parentId, branch.nextPage)}
                            >
                                Retry
                            </Button>
                        </Alert>
                    </li>
                )}
                {branch.loaded && branch.rows.length === 0 && (
                    <li>
                        <Empty className="gap-2 p-6">
                            <EmptyHeader>
                                <EmptyTitle>
                                    {parentId === null ? 'No root locations' : `No locations within ${parentName}`}
                                </EmptyTitle>
                                <EmptyDescription>
                                    {parentId === null
                                        ? 'There are no locations available at the root level.'
                                        : `No locations are assigned to ${parentName}.`}
                                </EmptyDescription>
                            </EmptyHeader>
                        </Empty>
                    </li>
                )}
                {branch.hasMore && !branch.error && (
                    <li>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={branch.loading}
                            onClick={() => void loadBranchPage(parentId, branch.nextPage)}
                        >
                            {branch.loading && <Spinner data-icon="inline-start"/>}
                            {branch.loading
                                ? `Loading locations within ${parentName}...`
                                : `Load more locations within ${parentName}`}
                        </Button>
                    </li>
                )}
            </>
        );
    };

    return (
        <section aria-label="Location hierarchy">
            <ul
                id={branchDomId(null)}
                aria-busy={branches.get(null)?.loading ?? false}
                className="flex flex-col gap-2"
            >
                {renderBranchRows(null, [], 'root locations')}
            </ul>
        </section>
    );
}