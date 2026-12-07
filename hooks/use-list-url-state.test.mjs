import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {JSDOM} from 'jsdom';
import {afterEach, beforeEach, describe, it} from 'node:test';
import {loadListUrlState} from './list-url-state-test-support.mjs';

const require = createRequire(import.meta.url);
const React = require('react');
const dom = new JSDOM('<!doctype html><html><body></body></html>', {url: 'http://localhost/products'});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.MutationObserver = dom.window.MutationObserver;
Object.defineProperty(globalThis, 'navigator', {value: dom.window.navigator, configurable: true});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const {act, cleanup, render} = await import('@testing-library/react');
const {useListUrlState, setUrl} = await loadListUrlState();
const defaults = {filterParam: 'status', filter: 'all', pageSize: 20, sorting: []};
let list;

function Harness() {
    list = useListUrlState(defaults);
    return null;
}

const wait = (ms) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));

function navigate(url) {
    act(() => window.history.replaceState(null, '', url));
}

describe('useListUrlState', {concurrency: false}, () => {
    beforeEach(() => {
        setUrl('/products');
    });

    afterEach(() => cleanup());

    it('restores the list from the URL', () => {
        setUrl('/products?q=nokia&status=draft&page=3&size=50&sort=-imei');
        render(React.createElement(Harness));
        assert.equal(list.search, 'nokia');
        assert.equal(list.searchInput, 'nokia');
        assert.equal(list.filter, 'draft');
        assert.deepEqual(list.pagination, {pageIndex: 2, pageSize: 50});
        assert.deepEqual(list.sorting, [{id: 'imei', desc: true}]);
    });

    it('goes back to the first page while typing, and writes the search once typing pauses', async () => {
        setUrl('/products?page=4');
        render(React.createElement(Harness));
        act(() => list.setSearchInput('nok'));
        act(() => list.setSearchInput('nokia'));
        assert.equal(list.searchInput, 'nokia');
        assert.equal(list.search, '');
        assert.equal(window.location.search, '');

        await wait(400);
        assert.equal(window.location.search, '?q=nokia');
        assert.equal(list.search, 'nokia');
    });

    it('applies a cleared search straight away', async () => {
        setUrl('/products?q=nokia');
        render(React.createElement(Harness));
        act(() => list.setSearchInput(''));
        await wait(0);
        assert.equal(window.location.search, '');
    });

    it('keeps paging done while the search settles', async () => {
        render(React.createElement(Harness));
        act(() => list.setSearchInput('nokia'));
        act(() => list.onPaginationChange({pageIndex: 1, pageSize: 20}));
        await wait(400);
        assert.equal(window.location.search, '?page=2&q=nokia');
    });

    it('keeps newer typing when its own earlier write arrives', async () => {
        render(React.createElement(Harness));
        act(() => list.setSearchInput('nok'));
        await wait(400);
        act(() => list.setSearchInput('noki'));
        navigate('/products?q=nok');
        assert.equal(list.searchInput, 'noki');
    });

    it('follows the search when the URL changes elsewhere', () => {
        render(React.createElement(Harness));
        navigate('/products?q=siemens');
        assert.equal(list.searchInput, 'siemens');
    });

    it('resets to the first page when the filter or sort changes', () => {
        setUrl('/products?page=4&view=list');
        render(React.createElement(Harness));
        act(() => list.setFilter('draft'));
        assert.equal(window.location.search, '?view=list&status=draft');

        navigate('/products?page=4');
        act(() => list.onSortingChange([{id: 'imei', desc: false}]));
        assert.equal(window.location.search, '?sort=imei');
    });

    it('writes pagination changes, including from an updater', () => {
        render(React.createElement(Harness));
        act(() => list.onPaginationChange((prev) => ({...prev, pageIndex: prev.pageIndex + 2})));
        assert.equal(window.location.search, '?page=3');
        act(() => list.onPaginationChange({pageIndex: 0, pageSize: 50}));
        assert.equal(window.location.search, '?size=50');
    });

    it('resets the search and filter, keeping the sort', () => {
        setUrl('/products?q=nokia&status=draft&page=2&sort=imei');
        render(React.createElement(Harness));
        act(() => list.reset());
        assert.equal(window.location.search, '?sort=imei');
        assert.equal(list.searchInput, '');
    });
});
