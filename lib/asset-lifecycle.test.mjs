import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {
    ASSET_LIFECYCLE_LABELS,
    ASSET_LIFECYCLES,
    DEFAULT_ASSET_LIFECYCLE,
    getAssetLifecycleLabel,
    isAssetLifecycle,
} from './asset-lifecycle.ts';

describe('asset lifecycle', () => {
    it('lists the Directus choices in order, defaulting to stored', () => {
        assert.deepEqual(ASSET_LIFECYCLES, ['stored', 'reserved', 'sold', 'write_off', 'lost', 'external']);
        assert.equal(DEFAULT_ASSET_LIFECYCLE, 'stored');
        assert.deepEqual(Object.keys(ASSET_LIFECYCLE_LABELS), [...ASSET_LIFECYCLES]);
    });

    it('recognises only the known choices', () => {
        for (const lifecycle of ASSET_LIFECYCLES) assert.equal(isAssetLifecycle(lifecycle), true);
        assert.equal(isAssetLifecycle('Stored'), false);
        assert.equal(isAssetLifecycle('write-off'), false);
        assert.equal(isAssetLifecycle(null), false);
        assert.equal(isAssetLifecycle(1), false);
    });

    it('labels known choices and passes unknown values through', () => {
        assert.equal(getAssetLifecycleLabel('write_off'), 'Write-off');
        assert.equal(getAssetLifecycleLabel('external'), 'External');
        assert.equal(getAssetLifecycleLabel('on_loan'), 'on_loan');
        assert.equal(getAssetLifecycleLabel(''), undefined);
        assert.equal(getAssetLifecycleLabel(null), undefined);
    });
});
