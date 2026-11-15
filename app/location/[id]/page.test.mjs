import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, describe, it} from 'node:test';
import typescript from 'typescript';

const require = createRequire(import.meta.url);
const React = require('react');
const {
    LOCATION_LIST_QUERY,
    LOCATION_PARENT_QUERY,
    LOCATION_PRODUCTS_QUERY
} = await import('../../locations/location-queries.ts');
const source = await readFile(new URL('./page.tsx', import.meta.url), 'utf8');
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
globalThis.Node = dom.window.Node;
globalThis.MutationObserver = dom.window.MutationObserver;
Object.defineProperty(globalThis, 'navigator', {value: dom.window.navigator, configurable: true});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const {cleanup, fireEvent, render, screen} = await import('@testing-library/react');
const queryCalls = [];
const productColumns = ['product-columns'];
const locationColumns = ['location-columns'];
let locationId = 'location-1';
let parentResponse;
let childrenResponse;
let productsResponse;

function MockDataTable({columns, data, isLoading, pagination, onPaginationChange, onSortingChange, rowCount}) {
    const table = columns === productColumns ? 'products' : 'locations';
    return React.createElement(
        'div',
        {'data-testid': `${table}-table`, 'aria-busy': String(isLoading), 'data-row-count': rowCount},
        React.createElement('output', {'data-testid': `${table}-page`}, String(pagination.pageIndex)),
        React.createElement('output', {'data-testid': `${table}-data`}, data.map((item) => item.id).join(',')),
        React.createElement('button', {
            type: 'button',
            onClick: () => onPaginationChange((current) => ({...current, pageIndex: current.pageIndex + 1})),
        }, `Next ${table} page`),
        React.createElement('button', {
            type: 'button',
            onClick: () => onSortingChange([{id: 'model', desc: true}]),
        }, `Sort ${table} by model`),
    );
}

function MockCard({children}) {
    return React.createElement('section', null, children);
}

function MockCardTitle({children}) {
    return React.createElement('h2', null, children);
}

function MockLink({children, href, onClick, ...props}) {
    return React.createElement('a', {href, onClick, ...props}, children);
}

function MockPageHeadbar({title}) {
    return React.createElement('h1', null, title);
}

function MockSkeleton(props) {
    return React.createElement('div', {'data-slot': 'skeleton', ...props});
}

const pageModule = {exports: {}};
new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier === 'next/link') return MockLink;
        if (specifier === 'next/navigation') return {useParams: () => ({id: locationId})};
        if (specifier === '@apollo/client/react') {
            return {
                useQuery: (query, options) => {
                    queryCalls.push({query, options});
                    if (query === LOCATION_PARENT_QUERY) return parentResponse;
                    if (query === LOCATION_LIST_QUERY) return childrenResponse;
                    if (query === LOCATION_PRODUCTS_QUERY) return productsResponse;
                    throw new Error('Unexpected query');
                },
            };
        }
        if (specifier === '@/components/data-table') return {DataTable: MockDataTable};
        if (specifier === '@/components/ui/skeleton') return {Skeleton: MockSkeleton};
        if (specifier === '@/components/page-headbar') return MockPageHeadbar;
        if (specifier === '@hugeicons/react') return {HugeiconsIcon: () => React.createElement('span')};
        if (specifier === '@hugeicons/core-free-icons') return {Location08Icon: {name: 'location'}};
        if (specifier === '@/components/status-badge') return {StatusBadge: ({status}) => React.createElement('span', null, status)};
        if (specifier === '@/app/locations/location-status') return {getLocationStatusLabel: (status) => status};
        if (specifier === '@/components/ui/card') {
            return {
                Card: MockCard,
                CardContent: ({children}) => children,
                CardHeader: ({children}) => children,
                CardTitle: MockCardTitle
            };
        }
        if (specifier === '@/app/locations/location-queries') {
            return {
                buildLocationFilterVariables: (parentId) => ({location: {id: {_eq: parentId}}}),
                LOCATION_LIST_QUERY,
                LOCATION_PARENT_QUERY,
                LOCATION_PRODUCTS_QUERY,
            };
        }
        if (specifier === '@/app/locations/columns') return {createLocationColumns: () => locationColumns};
        if (specifier === '@/app/locations/location-breadcrumb') {
            return {LocationBreadcrumb: () => React.createElement('nav', null, 'Location breadcrumb')};
        }
        if (specifier === '@/app/products/columns') return {columns: productColumns};
        if (specifier === '@/lib/env') return {appShortUrl: 'https://museum.example'};
        throw new Error(`Unexpected location page dependency: ${specifier}`);
    },
    pageModule,
    pageModule.exports,
);

const {default: LocationPage} = pageModule.exports;

function setLoadedResponses({
                                children = [{id: 'child-1'}],
                                childCount = 1,
                                products = [{id: 'product-1'}],
                                productCount = 21,
                            } = {}) {
    parentResponse = {
        data: {
            archive_location_by_id: {
                id: locationId,
                name: 'Storage Room',
                status: 'published',
                type: 'Room',
                slug: 'storage-room',
                description: null,
                geo: null,
                location: null,
            },
        },
        loading: false,
        error: null,
    };
    childrenResponse = {
        data: {archive_location: children, archive_location_aggregated: [{count: {id: childCount}}]},
        loading: false,
        error: null,
    };
    productsResponse = {
        data: {
            archive_location_by_id: {
                contains_products: products,
                contains_products_func: {count: productCount},
            },
        },
        loading: false,
        error: null,
    };
}

afterEach(() => {
    cleanup();
    queryCalls.length = 0;
    locationId = 'location-1';
    setLoadedResponses();
});

setLoadedResponses();

describe('Location detail contained products', () => {
    it('shows product rows and keeps product pagination and sorting independent from child locations', () => {
        render(React.createElement(LocationPage));

        assert.equal(screen.getByTestId('products-data').textContent, 'product-1');
        assert.equal(screen.getByTestId('products-table').getAttribute('data-row-count'), '21');
        assert.equal(screen.getByTestId('locations-data').textContent, 'child-1');
        assert.deepEqual(queryCalls.filter(({query}) => query === LOCATION_PRODUCTS_QUERY).at(-1).options.variables, {
            id: 'location-1',
            limit: 20,
            page: 1,
            sort: ['id'],
        });

        fireEvent.click(screen.getByRole('button', {name: 'Next products page'}));
        assert.equal(screen.getByTestId('products-page').textContent, '1');
        assert.equal(screen.getByTestId('locations-page').textContent, '0');
        assert.equal(queryCalls.filter(({query}) => query === LOCATION_PRODUCTS_QUERY).at(-1).options.variables.page, 2);
        assert.equal(queryCalls.filter(({query}) => query === LOCATION_LIST_QUERY).at(-1).options.variables.page, 1);

        fireEvent.click(screen.getByRole('button', {name: 'Next locations page'}));
        assert.equal(screen.getByTestId('products-page').textContent, '1');
        assert.equal(screen.getByTestId('locations-page').textContent, '1');

        fireEvent.click(screen.getByRole('button', {name: 'Sort products by model'}));
        assert.equal(screen.getByTestId('products-page').textContent, '0');
        assert.equal(screen.getByTestId('locations-page').textContent, '1');
        assert.deepEqual(queryCalls.filter(({query}) => query === LOCATION_PRODUCTS_QUERY).at(-1).options.variables.sort, ['-model', 'id']);
    });

    it('resets product pagination when navigating to a different location', () => {
        const view = render(React.createElement(LocationPage));
        fireEvent.click(screen.getByRole('button', {name: 'Next products page'}));
        assert.equal(screen.getByTestId('products-page').textContent, '1');

        locationId = 'location-2';
        view.rerender(React.createElement(LocationPage));

        assert.equal(screen.getByTestId('products-page').textContent, '0');
        assert.equal(queryCalls.filter(({query}) => query === LOCATION_PRODUCTS_QUERY).at(-1).options.variables.id, 'location-2');
        assert.equal(queryCalls.filter(({query}) => query === LOCATION_PRODUCTS_QUERY).at(-1).options.variables.page, 1);
    });

    it('keeps the products section visible while products load', () => {
        setLoadedResponses({children: [], childCount: null});
        productsResponse = {data: undefined, loading: true, error: null};

        render(React.createElement(LocationPage));

        assert.ok(screen.getByRole('heading', {name: 'Storage Room'}));
        assert.ok(screen.getByRole('heading', {name: 'Contains products'}));
        assert.equal(screen.queryByRole('heading', {name: 'Contains...'}), null);
        const loadingStatus = screen.getByRole('status', {name: 'Loading contained products'});
        assert.ok(loadingStatus.querySelectorAll('[data-slot="skeleton"]').length > 0);
        assert.equal(screen.queryByTestId('products-table'), null);
    });

    it('hides both contained sections when they have no entries', () => {
        setLoadedResponses({children: [], childCount: null, products: [], productCount: null});

        render(React.createElement(LocationPage));

        assert.equal(screen.queryByRole('heading', {name: 'Contains...'}), null);
        assert.equal(screen.queryByRole('heading', {name: 'Contains products'}), null);
    });

    it('keeps each section visible when its count indicates entries on another page', () => {
        setLoadedResponses({children: [], childCount: 3, products: [], productCount: 5});

        render(React.createElement(LocationPage));

        assert.ok(screen.getByRole('heading', {name: 'Contains...'}));
        assert.ok(screen.getByRole('heading', {name: 'Contains products'}));
        assert.equal(screen.getByTestId('locations-data').textContent, '');
        assert.equal(screen.getByTestId('products-data').textContent, '');
    });

    it('keeps sections visible when rows are returned without aggregate counts', () => {
        setLoadedResponses({
            children: [{id: 'child-1'}],
            childCount: null,
            products: [{id: 'product-1'}],
            productCount: null
        });

        render(React.createElement(LocationPage));

        assert.ok(screen.getByRole('heading', {name: 'Contains...'}));
        assert.ok(screen.getByRole('heading', {name: 'Contains products'}));
        assert.equal(screen.getByTestId('locations-data').textContent, 'child-1');
        assert.equal(screen.getByTestId('products-data').textContent, 'product-1');
    });

    it('keeps the child locations section visible while children load', () => {
        setLoadedResponses({children: [], childCount: null, products: [], productCount: null});
        childrenResponse = {data: undefined, loading: true, error: null};

        render(React.createElement(LocationPage));

        assert.ok(screen.getByRole('heading', {name: 'Contains...'}));
        const loadingStatus = screen.getByRole('status', {name: 'Loading contained locations'});
        assert.ok(loadingStatus.querySelectorAll('[data-slot="skeleton"]').length > 0);
        assert.equal(screen.queryByTestId('locations-table'), null);
        assert.equal(screen.queryByRole('heading', {name: 'Contains products'}), null);
    });

    it('shows both section skeletons when both queries load', () => {
        setLoadedResponses({children: [], childCount: null, products: [], productCount: null});
        childrenResponse = {data: undefined, loading: true, error: null};
        productsResponse = {data: undefined, loading: true, error: null};

        render(React.createElement(LocationPage));

        assert.ok(screen.getByRole('status', {name: 'Loading contained locations'}));
        assert.ok(screen.getByRole('status', {name: 'Loading contained products'}));
    });

    it('shows skeletons instead of stale rows while either query is refetching', () => {
        setLoadedResponses();
        childrenResponse = {...childrenResponse, loading: true};
        productsResponse = {...productsResponse, loading: true};

        render(React.createElement(LocationPage));

        assert.ok(screen.getByRole('status', {name: 'Loading contained locations'}));
        assert.ok(screen.getByRole('status', {name: 'Loading contained products'}));
        assert.equal(screen.queryByTestId('locations-table'), null);
        assert.equal(screen.queryByTestId('products-table'), null);
    });

    it('replaces section skeletons with tables when queries finish with entries', () => {
        setLoadedResponses({children: [], childCount: null, products: [], productCount: null});
        childrenResponse = {data: undefined, loading: true, error: null};
        productsResponse = {data: undefined, loading: true, error: null};
        const view = render(React.createElement(LocationPage));

        setLoadedResponses();
        view.rerender(React.createElement(LocationPage));

        assert.equal(screen.queryByRole('status', {name: 'Loading contained locations'}), null);
        assert.equal(screen.queryByRole('status', {name: 'Loading contained products'}), null);
        assert.equal(screen.getByTestId('locations-data').textContent, 'child-1');
        assert.equal(screen.getByTestId('products-data').textContent, 'product-1');
    });

    it('hides section skeletons and empty sections when loading resolves without entries', () => {
        setLoadedResponses({children: [], childCount: null, products: [], productCount: null});
        childrenResponse = {data: undefined, loading: true, error: null};
        productsResponse = {data: undefined, loading: true, error: null};
        const view = render(React.createElement(LocationPage));

        setLoadedResponses({children: [], childCount: null, products: [], productCount: null});
        view.rerender(React.createElement(LocationPage));

        assert.equal(screen.queryByRole('status', {name: 'Loading contained locations'}), null);
        assert.equal(screen.queryByRole('status', {name: 'Loading contained products'}), null);
        assert.equal(screen.queryByRole('heading', {name: 'Contains...'}), null);
        assert.equal(screen.queryByRole('heading', {name: 'Contains products'}), null);
    });

    it('keeps the child locations section visible when loading fails', () => {
        setLoadedResponses({children: [], childCount: null, products: [], productCount: null});
        childrenResponse = {data: undefined, loading: false, error: new Error('Network unavailable')};

        render(React.createElement(LocationPage));

        assert.ok(screen.getByRole('heading', {name: 'Contains...'}));
        assert.match(screen.getByRole('alert').textContent, /Unable to load contained locations: Network unavailable/);
        assert.equal(screen.queryByRole('heading', {name: 'Contains products'}), null);
    });

    it('reports product errors without hiding location details or child locations', () => {
        setLoadedResponses({children: [], childCount: null});
        productsResponse = {data: undefined, loading: true, error: new Error('Network unavailable')};

        render(React.createElement(LocationPage));

        assert.ok(screen.getByRole('heading', {name: 'Storage Room'}));
        assert.ok(screen.getByRole('heading', {name: 'Contains products'}));
        assert.equal(screen.queryByRole('heading', {name: 'Contains...'}), null);
        assert.match(screen.getByRole('alert').textContent, /Unable to load contained products: Network unavailable/);
        assert.equal(screen.queryByRole('status', {name: 'Loading contained products'}), null);
        assert.equal(screen.queryByTestId('products-table'), null);
    });
});