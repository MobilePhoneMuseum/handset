import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {parseSort, readListState, writeListState} from './list-url-state.ts';

const defaults = {filterParam: 'status', filter: 'all', pageSize: 20, sorting: [{id: 'name', desc: false}]};

describe('readListState', () => {
    it('falls back to the defaults for an empty query string', () => {
        assert.deepEqual(readListState(new URLSearchParams(), defaults), {
            search: '',
            filter: 'all',
            pageIndex: 0,
            pageSize: 20,
            sorting: [{id: 'name', desc: false}],
        });
    });

    it('reads the search, filter, 1-based page, page size and sort', () => {
        const params = new URLSearchParams('q=nokia&status=draft&page=3&size=50&sort=-imei,id');
        assert.deepEqual(readListState(params, defaults), {
            search: 'nokia',
            filter: 'draft',
            pageIndex: 2,
            pageSize: 50,
            sorting: [{id: 'imei', desc: true}, {id: 'id', desc: false}],
        });
    });

    it('ignores invalid pages, page sizes and sort fields, and caps the page size', () => {
        const params = new URLSearchParams('page=0&size=abc&sort=name;drop');
        const state = readListState(params, defaults);
        assert.equal(state.pageIndex, 0);
        assert.equal(state.pageSize, 20);
        assert.deepEqual(state.sorting, defaults.sorting);
        assert.equal(readListState(new URLSearchParams('size=5000'), defaults).pageSize, 100);
    });

    it('reads an empty sort as no sorting', () => {
        assert.deepEqual(parseSort(''), []);
        assert.deepEqual(readListState(new URLSearchParams('sort='), defaults).sorting, []);
    });
});

describe('writeListState', () => {
    it('writes changes and leaves other parameters alone', () => {
        const next = writeListState(new URLSearchParams('view=list'), {
            search: 'nokia',
            filter: 'draft',
            pageIndex: 1,
            pageSize: 50,
            sorting: [{id: 'imei', desc: true}],
        }, defaults);
        assert.equal(next.toString(), 'view=list&q=nokia&status=draft&page=2&size=50&sort=-imei');
    });

    it('drops values that match the defaults', () => {
        const next = writeListState(new URLSearchParams('q=nokia&status=draft&page=2&size=50&sort=-imei'), {
            search: '',
            filter: 'all',
            pageIndex: 0,
            pageSize: 20,
            sorting: [{id: 'name', desc: false}],
        }, defaults);
        assert.equal(next.toString(), '');
    });

    it('keeps an explicitly cleared sort that differs from the default', () => {
        assert.equal(writeListState(new URLSearchParams(), {sorting: []}, defaults).toString(), 'sort=');
    });

    it('round-trips through readListState', () => {
        const state = {
            search: 'a b&c',
            filter: 'published',
            pageIndex: 4,
            pageSize: 10,
            sorting: [{id: 'id', desc: true}]
        };
        assert.deepEqual(readListState(writeListState(new URLSearchParams(), state, defaults), defaults), state);
    });
});
