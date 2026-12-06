import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, describe, it} from 'node:test';
import typescript from 'typescript';

const require = createRequire(import.meta.url);
const React = require('react');
const source = await readFile(new URL('./asset-sections.tsx', import.meta.url), 'utf8');
const compiled = typescript.transpileModule(source, {
    compilerOptions: {
        esModuleInterop: true,
        jsx: typescript.JsxEmit.ReactJSX,
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020,
    },
}).outputText;
const dom = new JSDOM('<!doctype html><html><body></body></html>', {url: 'http://localhost'});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.MutationObserver = dom.window.MutationObserver;
Object.defineProperty(globalThis, 'navigator', {value: dom.window.navigator, configurable: true});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const {cleanup, fireEvent, render, screen} = await import('@testing-library/react');
const ASSETS_QUERY = {name: 'assets'};
const LOCATION_ASSETS_QUERY = {name: 'location-assets'};
const assetColumns = [{id: 'id'}];
const queryCalls = [];
let response;

function MockDataTable({data, rowCount, pagination, onPaginationChange, sorting, onSortingChange, isLoading, empty}) {
    return React.createElement('div', {
            'data-testid': 'assets-table',
            'data-row-count': rowCount,
            'data-loading': String(isLoading),
            'data-empty-title': empty?.title,
        },
        React.createElement('span', {'data-testid': 'assets-data'}, data.map((asset) => asset.id).join(',')),
        React.createElement('span', {'data-testid': 'assets-page'}, pagination.pageIndex),
        React.createElement('span', {'data-testid': 'assets-sort'}, JSON.stringify(sorting)),
        React.createElement('button', {
            type: 'button',
            onClick: () => onPaginationChange((prev) => ({...prev, pageIndex: prev.pageIndex + 1})),
        }, 'Next page'),
        React.createElement('button', {
            type: 'button',
            onClick: () => onSortingChange([{id: 'name', desc: true}]),
        }, 'Sort by name'),
    );
}

const componentModule = {exports: {}};
new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier === '@/lib/sort-fields') return require('../../lib/sort-fields.ts');
        if (specifier === '@apollo/client/react') {
            return {
                useQuery: (query, options) => {
                    queryCalls.push({query, options});
                    return response;
                },
            };
        }
        if (specifier === '@/components/data-table') return {DataTable: MockDataTable};
        if (specifier === '@/app/assets/columns') return {columns: assetColumns};
        if (specifier === '@/app/assets/queries') return {ASSETS_QUERY, LOCATION_ASSETS_QUERY};
        if (specifier === '@/components/query-error') {
            return {
                QueryError: ({
                                 subject,
                                 error
                             }) => React.createElement('div', {role: 'alert'}, `Unable to load ${subject}: ${error.message}`),
            };
        }
        throw new Error(`Unexpected asset sections dependency: ${specifier}`);
    },
    componentModule,
    componentModule.exports,
);
const {LocationAssetsSection, ProductAssetsSection} = componentModule.exports;

function locationResponse(assets, count = assets.length) {
    return {
        data: {
            archive_location_by_id: {
                id: 'loc-1',
                assets: assets.map((id) => (id === null ? null : {id})),
                assets_func: {count},
            },
        },
        loading: false,
        error: undefined,
    };
}

afterEach(() => {
    cleanup();
    queryCalls.length = 0;
});

describe('LocationAssetsSection', {concurrency: false}, () => {
    it('lists the location assets, skipping null rows, with the total count', () => {
        response = locationResponse(['a-1', null, 'a-2'], 25);
        render(React.createElement(LocationAssetsSection, {locationId: 'loc-1'}));

        assert.ok(screen.getByRole('heading', {name: 'Has Assets...'}));
        assert.equal(screen.getByTestId('assets-data').textContent, 'a-1,a-2');
        assert.equal(screen.getByTestId('assets-table').getAttribute('data-row-count'), '25');
        assert.equal(queryCalls.at(-1).query, LOCATION_ASSETS_QUERY);
        assert.deepEqual(queryCalls.at(-1).options.variables, {id: 'loc-1', limit: 20, page: 1, sort: ['id']});
    });

    it('pages, and resets to the first page with an ID tiebreak when sorting changes', () => {
        response = locationResponse(['a-1'], 25);
        render(React.createElement(LocationAssetsSection, {locationId: 'loc-1'}));

        fireEvent.click(screen.getByRole('button', {name: 'Next page'}));
        assert.equal(queryCalls.at(-1).options.variables.page, 2);

        fireEvent.click(screen.getByRole('button', {name: 'Sort by name'}));
        assert.equal(screen.getByTestId('assets-page').textContent, '0');
        assert.deepEqual(queryCalls.at(-1).options.variables, {id: 'loc-1', limit: 20, page: 1, sort: ['-name', 'id']});
    });

    it('says so when the location has no assets', () => {
        response = locationResponse([]);
        render(React.createElement(LocationAssetsSection, {locationId: 'loc-1'}));

        assert.ok(screen.getByRole('heading', {name: 'Has Assets...'}));
        assert.equal(screen.getByTestId('assets-table').getAttribute('data-empty-title'), 'No assets here');
    });

    it('shows the table while loading and an error when the query fails', () => {
        response = {data: undefined, loading: true, error: undefined};
        const view = render(React.createElement(LocationAssetsSection, {locationId: 'loc-1'}));
        assert.equal(screen.getByTestId('assets-table').getAttribute('data-loading'), 'true');

        response = {data: undefined, loading: false, error: new Error('Forbidden')};
        view.rerender(React.createElement(LocationAssetsSection, {locationId: 'loc-1'}));
        assert.equal(screen.getByRole('alert').textContent, 'Unable to load assets: Forbidden');
        assert.equal(screen.queryByTestId('assets-table'), null);
    });
});

describe('ProductAssetsSection', {concurrency: false}, () => {
    it('lists assets filtered to the product', () => {
        response = {
            data: {asset: [{id: 'a-3'}], asset_aggregated: [{count: {id: 1}}]},
            loading: false,
            error: undefined,
        };
        render(React.createElement(ProductAssetsSection, {productId: 'pr-1'}));

        assert.ok(screen.getByRole('heading', {name: 'Linked Assets...'}));
        assert.equal(screen.getByTestId('assets-data').textContent, 'a-3');
        assert.equal(queryCalls.at(-1).query, ASSETS_QUERY);
        assert.deepEqual(queryCalls.at(-1).options.variables, {
            limit: 20,
            page: 1,
            filter: {product: {id: {_eq: 'pr-1'}}},
            sort: ['id'],
        });
    });

    it('says so when no assets are linked', () => {
        response = {data: {asset: [], asset_aggregated: [{count: {id: 0}}]}, loading: false, error: undefined};
        render(React.createElement(ProductAssetsSection, {productId: 'pr-1'}));

        assert.ok(screen.getByRole('heading', {name: 'Linked Assets...'}));
        assert.equal(screen.getByTestId('assets-table').getAttribute('data-empty-title'), 'No linked assets');
    });
});
