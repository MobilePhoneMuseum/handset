// List pages keep their search, filter, page and sort in the URL, so returning to a list (e.g. with Back)
// restores it. Values that match the defaults are left out to keep URLs short.

export interface ListSort {
    id: string;
    desc: boolean;
}

export interface ListState {
    search: string;
    filter: string;
    pageIndex: number;
    pageSize: number;
    sorting: ListSort[];
}

export interface ListStateDefaults {
    /** The query parameter holding the list's filter, e.g. `status` or `lifecycle`. */
    filterParam: string;
    filter: string;
    pageSize: number;
    sorting: ListSort[];
}

export const LIST_PARAMS = {search: 'q', page: 'page', pageSize: 'size', sort: 'sort'} as const;

const MAX_PAGE_SIZE = 100;
const sortFieldPattern = /^[A-Za-z0-9_.]+$/;

function parsePositiveInt(value: string | null): number | null {
    if (!value || !/^\d+$/.test(value)) return null;
    const parsed = Number(value);
    return parsed >= 1 ? parsed : null;
}

export function parseSort(value: string | null): ListSort[] | null {
    if (value === null) return null;
    const sorting = value.split(',').filter(Boolean).map((field) => ({
        id: field.replace(/^-/, ''),
        desc: field.startsWith('-'),
    }));
    return sorting.every((item) => sortFieldPattern.test(item.id)) ? sorting : null;
}

export function formatSort(sorting: ListSort[]): string {
    return sorting.map((item) => (item.desc ? `-${item.id}` : item.id)).join(',');
}

export function readListState(params: URLSearchParams, defaults: ListStateDefaults): ListState {
    const page = parsePositiveInt(params.get(LIST_PARAMS.page));
    const pageSize = parsePositiveInt(params.get(LIST_PARAMS.pageSize));

    return {
        search: params.get(LIST_PARAMS.search) ?? '',
        filter: params.get(defaults.filterParam) || defaults.filter,
        pageIndex: page ? page - 1 : 0,
        pageSize: pageSize ? Math.min(pageSize, MAX_PAGE_SIZE) : defaults.pageSize,
        sorting: parseSort(params.get(LIST_PARAMS.sort)) ?? defaults.sorting,
    };
}

function setOrDelete(params: URLSearchParams, name: string, value: string, defaultValue: string) {
    if (value === defaultValue) params.delete(name);
    else params.set(name, value);
}

/** Applies the changes to a copy of `params`, leaving other parameters as they are. */
export function writeListState(
    params: URLSearchParams,
    changes: Partial<ListState>,
    defaults: ListStateDefaults,
): URLSearchParams {
    const next = new URLSearchParams(params);
    if (changes.search !== undefined) setOrDelete(next, LIST_PARAMS.search, changes.search, '');
    if (changes.filter !== undefined) setOrDelete(next, defaults.filterParam, changes.filter, defaults.filter);
    if (changes.pageIndex !== undefined) setOrDelete(next, LIST_PARAMS.page, String(changes.pageIndex + 1), '1');
    if (changes.pageSize !== undefined) {
        setOrDelete(next, LIST_PARAMS.pageSize, String(changes.pageSize), String(defaults.pageSize));
    }
    if (changes.sorting !== undefined) {
        setOrDelete(next, LIST_PARAMS.sort, formatSort(changes.sorting), formatSort(defaults.sorting));
    }
    return next;
}
