'use client';

import React from 'react';
import {useSearchParams} from 'next/navigation';
import type {OnChangeFn, PaginationState, SortingState} from '@tanstack/react-table';
import {type ListState, type ListStateDefaults, readListState, writeListState} from '@/lib/list-url-state';

const SEARCH_DEBOUNCE_MS = 350;

/**
 * A list page's search, filter, pagination and sorting, kept in the URL (see lib/list-url-state) so they survive
 * leaving the page and coming back. `defaults` must be stable, e.g. declared at module level.
 */
export function useListUrlState(defaults: ListStateDefaults) {
    const searchParams = useSearchParams();
    const state = React.useMemo(
        () => readListState(new URLSearchParams(searchParams.toString()), defaults),
        [searchParams, defaults],
    );

    // The input updates on every keystroke; the URL (and so the query) only once typing pauses.
    const [searchInput, setSearchInput] = React.useState(state.search);
    const [urlSearch, setUrlSearch] = React.useState(state.search);
    const [writtenSearch, setWrittenSearch] = React.useState(state.search);
    if (urlSearch !== state.search) {
        setUrlSearch(state.search);
        // Follow changes made elsewhere (Back, reset), but not our own write catching up with newer typing.
        if (state.search !== writtenSearch) setSearchInput(state.search);
    }

    const update = React.useCallback((changes: Partial<ListState>) => {
        // Read the live URL, so several updates in one event build on each other.
        const next = writeListState(new URLSearchParams(window.location.search), changes, defaults).toString();
        // Replacing rather than pushing keeps Back meaning "the previous page", not "the previous filter".
        window.history.replaceState(null, '', next ? `?${next}` : window.location.pathname);
    }, [defaults]);

    const commitSearch = React.useCallback((search: string) => {
        setWrittenSearch(search);
        update({search});
    }, [update]);

    const changeSearchInput = React.useCallback((value: string) => {
        setSearchInput(value);
        // Back to the first page as soon as the search changes, so paging while it settles is kept.
        update({pageIndex: 0});
    }, [update]);

    React.useEffect(() => {
        if (searchInput === state.search) return;
        // Clearing the search applies straight away.
        const timer = setTimeout(() => commitSearch(searchInput), searchInput ? SEARCH_DEBOUNCE_MS : 0);
        return () => clearTimeout(timer);
    }, [searchInput, state.search, commitSearch]);

    const pagination = React.useMemo<PaginationState>(
        () => ({pageIndex: state.pageIndex, pageSize: state.pageSize}),
        [state.pageIndex, state.pageSize],
    );

    const onPaginationChange = React.useCallback<OnChangeFn<PaginationState>>((updater) => {
        const next = typeof updater === 'function' ? updater(pagination) : updater;
        update({pageIndex: next.pageIndex, pageSize: next.pageSize});
    }, [pagination, update]);

    const onSortingChange = React.useCallback<OnChangeFn<SortingState>>((updater) => {
        const next = typeof updater === 'function' ? updater(state.sorting) : updater;
        update({sorting: next.map(({id, desc}) => ({id, desc})), pageIndex: 0});
    }, [state.sorting, update]);

    const setFilter = React.useCallback((filter: string) => update({filter, pageIndex: 0}), [update]);

    const reset = React.useCallback(() => {
        setSearchInput('');
        setWrittenSearch('');
        update({search: '', filter: defaults.filter, pageIndex: 0});
    }, [defaults, update]);

    return {
        /** The search as applied to the URL and the query. */
        search: state.search,
        searchInput,
        setSearchInput: changeSearchInput,
        filter: state.filter,
        setFilter,
        pagination,
        onPaginationChange,
        sorting: state.sorting as SortingState,
        onSortingChange,
        reset,
    };
}
