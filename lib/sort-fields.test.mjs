import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {toSortFields} from './sort-fields.ts';

describe('toSortFields', () => {
    it('sorts plain columns by their own field', () => {
        assert.deepEqual(toSortFields([{id: 'imei', desc: false}, {id: 'status', desc: true}]), ['imei', '-status']);
    });

    it('sorts related records by name: model by brand then model, location by its name', () => {
        assert.deepEqual(toSortFields([{id: 'model', desc: true}]), ['-model_id.brand_id.name', '-model_id.name']);
        assert.deepEqual(toSortFields([{id: 'location', desc: false}]), ['location.name']);
    });

    it('adds an ID tiebreak when asked, once', () => {
        assert.deepEqual(toSortFields([{id: 'name', desc: false}], {tiebreak: true}), ['name', 'id']);
        assert.deepEqual(toSortFields([{id: 'id', desc: true}], {tiebreak: true}), ['-id']);
        assert.deepEqual(toSortFields([], {tiebreak: true}), ['id']);
        assert.deepEqual(toSortFields([]), []);
    });
});
