import type {ProductLookup, QuickScanProduct} from '@/app/quick-scan/queries';

export type AuditProduct = QuickScanProduct;

// missing: expected here, not scanned yet. present: expected and scanned. new: scanned, but recorded elsewhere.
export type AuditStatus = 'missing' | 'present' | 'new';

// For new rows, `product.location` is still the location the product is moving from.
export type AuditRow = {
    product: AuditProduct;
    status: AuditStatus;
};

export type AuditSummary = Record<AuditStatus, AuditRow[]>;

export function initAudit(products: AuditProduct[]): AuditRow[] {
    return products.map((product) => ({product, status: 'missing'}));
}

export function findAuditRow(rows: AuditRow[], lookup: ProductLookup): AuditRow | undefined {
    if ('id' in lookup) return rows.find((row) => String(row.product.id) === String(lookup.id));
    const imei = lookup.imei.trim().toLowerCase();
    return rows.find((row) => row.product.imei?.trim().toLowerCase() === imei);
}

export function markPresent(rows: AuditRow[], productId: string): AuditRow[] {
    return rows.map((row) => String(row.product.id) === String(productId) && row.status === 'missing'
        ? {...row, status: 'present'}
        : row);
}

/** Adds a scanned product that was not in the expected list. One already recorded here counts as present. */
export function addAuditProduct(rows: AuditRow[], product: AuditProduct, locationId: string): AuditRow[] {
    if (rows.some((row) => String(row.product.id) === String(product.id))) return rows;
    const status = String(product.location?.id) === String(locationId) ? 'present' : 'new';
    return [...rows, {product, status}];
}

/** Reverses a scan: new products leave the audit, present ones go back to missing. Missing ones have nothing to undo. */
export function undoAuditScan(rows: AuditRow[], productId: string): AuditRow[] {
    return rows.flatMap((row): AuditRow[] => {
        if (String(row.product.id) !== String(productId)) return [row];
        if (row.status === 'new') return [];
        return [{...row, status: 'missing'}];
    });
}

export function summariseAudit(rows: AuditRow[]): AuditSummary {
    return {
        missing: rows.filter((row) => row.status === 'missing'),
        present: rows.filter((row) => row.status === 'present'),
        new: rows.filter((row) => row.status === 'new'),
    };
}
