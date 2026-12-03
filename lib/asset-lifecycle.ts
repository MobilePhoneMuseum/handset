// Mirrors the choices on the Directus `asset.lifecycle` field, which GraphQL does not expose.
export const ASSET_LIFECYCLES = ['stored', 'reserved', 'sold', 'write_off', 'lost', 'external'] as const;

export type AssetLifecycle = typeof ASSET_LIFECYCLES[number];

export const DEFAULT_ASSET_LIFECYCLE: AssetLifecycle = 'stored';

export const ASSET_LIFECYCLE_LABELS: Record<AssetLifecycle, string> = {
    stored: 'Stored',
    reserved: 'Reserved',
    sold: 'Sold',
    write_off: 'Write-off',
    lost: 'Lost',
    external: 'External',
};

export function isAssetLifecycle(value: unknown): value is AssetLifecycle {
    return typeof value === 'string' && (ASSET_LIFECYCLES as readonly string[]).includes(value);
}

/** Known values get their label; anything added in Directus later is shown as its raw value. */
export function getAssetLifecycleLabel(lifecycle?: string | null): string | undefined {
    if (!lifecycle) return undefined;
    return isAssetLifecycle(lifecycle) ? ASSET_LIFECYCLE_LABELS[lifecycle] : lifecycle;
}
