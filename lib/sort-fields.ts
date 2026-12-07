// Turns a table's sorting into Directus sort fields.

export interface SortItem {
    id: string;
    desc: boolean;
}

/** Columns that show a related record sort by what they show (its name), not by its ID. */
export const RELATED_SORT_FIELDS: Record<string, string[]> = {
    model: ['model_id.brand_id.name', 'model_id.name'],
    location: ['location.name'],
};

/**
 * Directus sort fields for `sorting`, descending ones prefixed with "-". With `tiebreak`, `id` is added last (unless
 * already there) so rows with equal values keep a stable order across pages.
 */
export function toSortFields(sorting: readonly SortItem[], {tiebreak = false}: { tiebreak?: boolean } = {}): string[] {
    const fields = sorting.flatMap(({id, desc}) =>
        (RELATED_SORT_FIELDS[id] ?? [id]).map((field) => (desc ? `-${field}` : field)));
    if (tiebreak && !fields.some((field) => field.replace(/^-/, '') === 'id')) fields.push('id');
    return fields;
}
