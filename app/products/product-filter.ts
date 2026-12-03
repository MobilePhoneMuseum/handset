import type {Product_Filter} from '@/types/gql/graphql';
import {parseScanCode} from '@/lib/scan-code';

/**
 * Builds the Directus filter for the Products table. Every search word must match at least one of
 * ID (exact, numeric words only), IMEI, model name, model display name or brand name, so a query
 * such as "Nokia 3310" can match the brand and the model across different relations. A full product
 * URI on the short URL host (e.g. i.mpm.ax/pr/123) matches that product's ID only.
 */
export function buildProductFilter(search: string, status: string, shortUrlHost: string): Product_Filter | undefined {
    const words = search.trim().split(/\s+/).filter(Boolean);
    const conditions: Product_Filter[] = words.map((word) => {
        const productId = parseProductUri(word, shortUrlHost);
        if (productId !== undefined) {
            return {id: {_eq: productId}};
        }

        return {
            _or: [
                ...(/^\d+$/.test(word) ? [{id: {_eq: Number(word)}}] : []),
                {imei: {_icontains: word}},
                {model_id: {name: {_icontains: word}}},
                {model_id: {display_name: {_icontains: word}}},
                {model_id: {brand_id: {name: {_icontains: word}}}},
            ],
        };
    });

    if (status && status !== 'all') {
        conditions.push({status: {_eq: status}});
    }

    return conditions.length > 0 ? {_and: conditions} : undefined;
}

function parseProductUri(word: string, shortUrlHost: string): number | undefined {
    try {
        const code = parseScanCode(word, shortUrlHost);
        return code.kind === 'product' ? Number(code.id) : undefined;
    } catch {
        return undefined;
    }
}
