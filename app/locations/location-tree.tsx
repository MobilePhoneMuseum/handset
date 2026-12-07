'use client';

import React from 'react';
import Link from 'next/link';
import {useApolloClient} from '@apollo/client/react';
import {LocationRowActions} from './columns';
import {Alert, AlertDescription, AlertTitle} from '@/components/ui/alert';
import {StatusBadge} from '@/components/status-badge';
import {getLocationStatusLabel} from './location-status';
import {linkClassName} from '@/lib/link-style';
import {Button} from '@/components/ui/button';
import {Empty, EmptyDescription, EmptyHeader, EmptyTitle} from '@/components/ui/empty';
import {Skeleton} from '@/components/ui/skeleton';
import {Spinner} from '@/components/ui/spinner';
import {subscribeToLocationChanges} from '@/lib/apollo/location-cache';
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

type BranchPageResult = {
    receivedRows: LocationRow[];
    total: number | null;
};

export function LocationTree({active = true}: { active?: boolean } = {}) {
    const client = useApolloClient();
    const [branches, setBranches] = React.useState<Map<LocationParentId, LocationBranch>>(
        () => new Map([[null, createBranch(true)]]),
    );
    const branchesRef = React.useRef(branches);
    const pendingRequests = React.useRef(new Set<string>());
    // Bumped whenever locations change so responses requested before the change are discarded.
    const generationRef = React.useRef(0);
    branchesRef.current = branches;

    const updateBranch = React.useCallback((parentId: LocationParentId, update: (branch: LocationBranch) => LocationBranch) => {
        const nextBranches = new Map(branchesRef.current);
        const currentBranch = nextBranches.get(parentId) ?? createBranch(parentId === null);
        nextBranches.set(parentId, update(currentBranch));
        branchesRef.current = nextBranches;
        setBranches(nextBranches);
    }, []);

    const fetchBranchPage = React.useCallback(async (
        parentId: LocationParentId,
        page: number,
    ): Promise<BranchPageResult> => {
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

        return {
            receivedRows: result.data?.archive_location ?? [],
            total: result.data?.archive_location_aggregated?.[0]?.count?.id ?? null,
        };
    }, [client]);

    const loadBranchPage = React.useCallback(async (parentId: LocationParentId, page: number) => {
        const generation = generationRef.current;
        const requestKey = JSON.stringify([generation, parentId, page]);
        if (pendingRequests.current.has(requestKey)) return;
        pendingRequests.current.add(requestKey);

        updateBranch(parentId, (branch) => ({...branch, loading: true, error: null}));

        try {
            const {receivedRows, total: receivedTotal} = await fetchBranchPage(parentId, page);
            if (generation !== generationRef.current) return;

            updateBranch(parentId, (branch) => {
                const rows = mergeLocationRows(branch.rows, receivedRows);
                const total = receivedTotal ?? branch.total;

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
            if (generation !== generationRef.current) return;
            updateBranch(parentId, (branch) => ({
                ...branch,
                loading: false,
                error: getErrorMessage(error),
            }));
        } finally {
            pendingRequests.current.delete(requestKey);
        }
    }, [fetchBranchPage, updateBranch]);

    /** Refetches the pages a branch already showed, replacing its rows once all of them arrive. */
    const reloadBranch = React.useCallback(async (parentId: LocationParentId, pageCount: number, generation: number) => {
        try {
            let rows: LocationRow[] = [];
            let total: number | null = null;
            let hasMore = false;
            let page = 1;

            for (; page <= pageCount; page += 1) {
                const result = await fetchBranchPage(parentId, page);
                if (generation !== generationRef.current) return;

                const mergedRows = mergeLocationRows(rows, result.receivedRows);
                total = result.total ?? total;
                hasMore = result.receivedRows.length > 0
                    && mergedRows.length > rows.length
                    && (total === null || mergedRows.length < total);
                rows = mergedRows;
                if (!hasMore) break;
            }

            const loadedPages = Math.min(page, pageCount);
            updateBranch(parentId, (branch) => ({
                ...branch,
                rows,
                total,
                nextPage: loadedPages + 1,
                loading: false,
                error: null,
                loaded: true,
                hasMore,
            }));
        } catch (error) {
            if (generation !== generationRef.current) return;
            // Drop the stale rows so Retry starts again from the first page.
            updateBranch(parentId, (branch) => ({
                ...createBranch(branch.expanded),
                error: getErrorMessage(error),
            }));
        }
    }, [fetchBranchPage, updateBranch]);

    const reloadTree = React.useCallback(() => {
        const rootBranch = branchesRef.current.get(null);
        // Nothing has been shown yet; the first activation loads fresh data.
        if (!rootBranch?.loaded && !rootBranch?.loading) return;

        generationRef.current += 1;
        const generation = generationRef.current;
        const reloads: Array<[LocationParentId, number]> = [];
        const nextBranches = new Map<LocationParentId, LocationBranch>();

        branchesRef.current.forEach((branch, parentId) => {
            if (parentId === null || branch.expanded) {
                reloads.push([parentId, Math.max(1, branch.nextPage - 1)]);
                nextBranches.set(parentId, {...branch, loading: true, error: null});
            } else {
                // Collapsed branches reload when they are next expanded.
                nextBranches.set(parentId, createBranch(branch.expanded));
            }
        });

        branchesRef.current = nextBranches;
        setBranches(nextBranches);
        reloads.forEach(([parentId, pageCount]) => void reloadBranch(parentId, pageCount, generation));
    }, [reloadBranch]);

    React.useEffect(() => subscribeToLocationChanges(client, reloadTree), [client, reloadTree]);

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
                                ) : (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon-xs"
                                        className="shrink-0 pointer-coarse:size-10"
                                        aria-label={`${childBranch?.expanded ? 'Collapse' : 'Expand'} ${locationName}`}
                                        aria-expanded={childBranch?.expanded ?? false}
                                        aria-controls={childBranchId}
                                        onClick={() => toggleBranch(location.id)}
                                    >
                                        <span aria-hidden="true">{childBranch?.expanded ? '−' : '+'}</span>
                                    </Button>
                                )}
                                <Link href={`/location/${encodeURIComponent(location.id)}`}
                                      className={`min-w-0 break-words ${linkClassName}`}>
                                    {locationName}
                                </Link>
                                {location.status && (
                                    <StatusBadge status={location.status}
                                                 label={getLocationStatusLabel(location.status)}/>
                                )}
                                <LocationRowActions location={location}/>
                            </div>
                            {!isCycle && hasNoChildren && (
                                <div id={childBranchId} hidden={!childBranch?.expanded}>
                                    <Empty className="ml-5 gap-1 border-0 p-3 text-left sm:ml-8">
                                        <EmptyHeader className="items-start gap-1">
                                            <EmptyTitle>No contained locations</EmptyTitle>
                                            <EmptyDescription>
                                                No locations are assigned to {locationName}.
                                            </EmptyDescription>
                                        </EmptyHeader>
                                    </Empty>
                                </div>
                            )}
                            {!isCycle && !hasNoChildren && (
                                <ul
                                    id={childBranchId}
                                    hidden={!childBranch?.expanded}
                                    aria-busy={childBranch?.loading ?? false}
                                    className="ml-3 flex flex-col gap-2 border-l pl-2 sm:ml-6 sm:pl-4"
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
                        {/* Long parent names wrap rather than push the button off narrow screens. */}
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-auto min-h-9 py-2 text-left whitespace-normal pointer-coarse:h-auto pointer-coarse:min-h-10"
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