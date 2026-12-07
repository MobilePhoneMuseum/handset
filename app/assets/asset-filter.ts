import type {Asset_Filter} from '@/types/gql/schema';
import {parseScanCode} from '@/lib/scan-code';

/**
 * Builds the Directus filter for the Assets table. Every search word must match at least one of
 * ID (exact, numeric words only), name, type, serial or description. A full asset URI on the short
 * URL host (e.g. i.mpm.ax/a/123) matches that asset's ID only.
 */
export function buildAssetFilter(search: string, lifecycle: string, shortUrlHost: string): Asset_Filter | undefined {
    const words = search.trim().split(/\s+/).filter(Boolean);
    const conditions: Asset_Filter[] = words.map((word) => {
        const assetId = parseAssetUri(word, shortUrlHost);
        if (assetId !== undefined) {
            return {id: {_eq: assetId}};
        }

        return {
            _or: [
                ...(/^\d+$/.test(word) ? [{id: {_eq: Number(word)}}] : []),
                {name: {_icontains: word}},
                {type: {_icontains: word}},
                {serial: {_icontains: word}},
                {description: {_icontains: word}},
            ],
        };
    });

    if (lifecycle && lifecycle !== 'all') {
        conditions.push({lifecycle: {_eq: lifecycle}});
    }

    return conditions.length > 0 ? {_and: conditions} : undefined;
}

function parseAssetUri(word: string, shortUrlHost: string): number | undefined {
    try {
        const code = parseScanCode(word, shortUrlHost);
        return code.kind === 'asset' ? Number(code.id) : undefined;
    } catch {
        return undefined;
    }
}
