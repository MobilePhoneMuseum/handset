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
const locationTypes = await import('../../../lib/location-type.ts');
const transpile = (source) => typescript.transpileModule(source, {
    compilerOptions: {
        esModuleInterop: true,
        jsx: typescript.JsxEmit.ReactJSX,
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020,
    },
}).outputText;
const compiled = transpile(await readFile(new URL('./page.tsx', import.meta.url), 'utf8'));
// The summary card is rendered for real, using the same stubs as the page, so its content stays covered here.
const summaryCardCompiled = transpile(await readFile(new URL('../../../components/locations/location-summary-card.tsx', import.meta.url), 'utf8'));
let resolveDependency;

function loadSummaryCard() {
    const summaryCardModule = {exports: {}};
    new Function('require', 'module', 'exports', summaryCardCompiled)(resolveDependency, summaryCardModule, summaryCardModule.exports);
    return summaryCardModule.exports;
}

const dom = new JSDOM('<!doctype html><html><body></body></html>', {url: 'http://localhost'});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.Node = dom.window.Node;
globalThis.MutationObserver = dom.window.MutationObserver;
Object.defineProperty(globalThis, 'navigator', {value: dom.window.navigator, configurable: true});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const {act, cleanup, fireEvent, render, screen} = await import('@testing-library/react');
const documentTitles = [];
const queryCalls = [];
const productColumns = ['product-columns'];
const locationColumns = ['location-columns'];
const locationLabelTemplate = {displayName: (item) => item.name || item.id};
const printLabelCalls = [];
const toastMessages = [];
let locationId = 'location-1';
let parentResponse;
let childrenResponse;
let productsResponse;
let printerConnected = true;
let printLabelBehavior = async () => true;
let previewProps;
const routerPushes = [];

function MockLabelPreviewDialog(props) {
    previewProps = props;
    return props.open
        ? React.createElement('section', {
            role: 'dialog',
            'aria-label': 'Location Label Preview',
            'data-item-id': props.item?.id,
        })
        : null;
}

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

function MockPageHeadbar({title, children}) {
    return React.createElement('header', null,
        React.createElement('h1', null, title),
        children,
    );
}

function MockDetailField({label, className, children}) {
    return React.createElement('div', {className},
        React.createElement('dt', null, label),
        React.createElement('dd', null, children));
}

function MockSkeleton(props) {
    return React.createElement('div', {'data-slot': 'skeleton', ...props});
}

const pageModule = {exports: {}};
new Function('require', 'module', 'exports', compiled)(
    resolveDependency = (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier === 'next/link') return MockLink;
        if (specifier === 'next/navigation') {
            return {useParams: () => ({id: locationId}), useRouter: () => ({push: (href) => routerPushes.push(href)})};
        }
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
        if (specifier === '@hugeicons/core-free-icons') {
            return {
                Location08Icon: {name: 'location'},
                Location02Icon: {name: 'parent'},
                MoreHorizontalIcon: {name: 'more'},
                PrinterIcon: {name: 'printer'},
                TaskDone01Icon: {name: 'audit'},
            };
        }
        if (specifier === '@/components/ui/dropdown-menu') {
            return {
                DropdownMenu: ({children}) => React.createElement('div', null, children),
                DropdownMenuContent: ({children}) => React.createElement('div', null, children),
                DropdownMenuGroup: ({children}) => React.createElement('div', null, children),
                DropdownMenuItem: ({children, ...props}) => React.createElement('button', props, children),
                DropdownMenuLabel: ({children}) => React.createElement('div', null, children),
                DropdownMenuTrigger: ({render}) => render,
            };
        }
        if (specifier === '@/components/ui/button') {
            return {Button: ({children, ...props}) => React.createElement('button', props, children)};
        }
        if (specifier === '@/components/locations/change-location-parent-dialog') {
            return {
                ChangeLocationParentDialog: (props) => props.open
                    ? React.createElement('section', {
                        role: 'dialog',
                        'aria-label': 'Change Parent Dialog',
                        'data-location-id': props.locationId,
                        'data-location-name': props.locationName,
                        'data-can-remove-parent': String(props.canRemoveParent),
                    })
                    : null,
            };
        }
        if (specifier === '@/hooks/use-printer') {
            return {
                usePrinter: () => ({
                    isConnected: printerConnected,
                    printLabel: (...args) => {
                        printLabelCalls.push(args);
                        return printLabelBehavior(...args);
                    },
                }),
            };
        }
        if (specifier === '@/components/ui/toast') {
            return {toast: {add: (message) => toastMessages.push(message)}};
        }
        if (specifier === '@/lib/printer/label-templates') return {locationLabelTemplate};
        if (specifier === '@/components/printer/label-preview-dialog') {
            return {LabelPreviewDialog: MockLabelPreviewDialog};
        }
        if (specifier === '@/app/products/columns') return {columns: productColumns};
        if (specifier === '@/components/status-badge') return {StatusBadge: ({status}) => React.createElement('span', null, status)};
        if (specifier === '@/app/locations/location-status') return {getLocationStatusLabel: (status) => status};
        if (specifier === '@/lib/location-type') return locationTypes;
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
        if (specifier === '@/lib/location-slug') return {location_slug: '/loc/'};
        if (specifier === '@/components/detail-field') return {DetailField: MockDetailField};
        if (specifier === '@/components/locations/location-summary-card') return loadSummaryCard();
        if (specifier === '@/lib/clipboard') return require('../../../lib/clipboard.ts');
        if (specifier === '@/lib/printer/quick-print') return require('../../../lib/printer/quick-print.ts');
        if (specifier === '@/components/query-error') {
            return {
                QueryError: ({
                                 subject,
                                 error
                             }) => React.createElement('div', {role: 'alert'}, `Unable to load ${subject}: ${error.message}`),
            };
        }
        if (specifier === '@/components/summary-card-skeleton') {
            return {
                SummaryCardSkeleton: ({label}) => React.createElement('div', {
                    role: 'status',
                    'aria-label': label
                })
            };
        }
        if (specifier === '@/hooks/use-document-title') return {useDocumentTitle: (title) => documentTitles.push(title)};
        if (specifier === '@/components/assets/asset-sections') {
            return {
                LocationAssetsSection: ({locationId: assetLocationId}) => React.createElement('section', {
                    'aria-label': 'Location assets',
                    'data-location-id': assetLocationId,
                }),
            };
        }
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
    printLabelCalls.length = 0;
    toastMessages.length = 0;
    printerConnected = true;
    printLabelBehavior = async () => true;
    previewProps = undefined;
    routerPushes.length = 0;
    locationId = 'location-1';
    setLoadedResponses();
});

setLoadedResponses();

describe('Location detail contained products', () => {
    it('opens the parent dialog for a root location from the Actions menu', () => {
        render(React.createElement(LocationPage));

        fireEvent.click(screen.getByRole('button', {name: 'Parent Location'}));

        const dialog = screen.getByRole('dialog', {name: 'Change Parent Dialog'});
        assert.ok(screen.getByRole('button', {name: 'Actions...'}));
        assert.equal(dialog.getAttribute('data-location-id'), 'location-1');
        assert.equal(dialog.getAttribute('data-location-name'), 'Storage Room');
        assert.equal(dialog.getAttribute('data-can-remove-parent'), 'false');
    });

    it('lists the assets recorded at the loaded location', () => {
        render(React.createElement(LocationPage));

        assert.equal(screen.getByRole('region', {name: 'Location assets'}).getAttribute('data-location-id'), 'location-1');
    });

    it('opens the audit for the location from the Actions menu', () => {
        render(React.createElement(LocationPage));

        fireEvent.click(screen.getByRole('button', {name: 'Audit Location'}));

        assert.deepEqual(routerPushes, ['/location/location-1/audit']);
    });

    it('allows unsetting a parent for a parented location', () => {
        parentResponse.data.archive_location_by_id.location = {id: 'parent-1', name: 'Museum'};
        render(React.createElement(LocationPage));

        fireEvent.click(screen.getByRole('button', {name: 'Parent Location'}));

        assert.equal(screen.getByRole('dialog', {name: 'Change Parent Dialog'}).getAttribute('data-can-remove-parent'), 'true');
    });

    it('does not show Actions until a location is loaded', () => {
        parentResponse = {data: undefined, loading: true, error: null};
        const view = render(React.createElement(LocationPage));
        assert.equal(screen.queryByRole('button', {name: 'Actions...'}), null);

        parentResponse = {data: {archive_location_by_id: null}, loading: false, error: null};
        view.rerender(React.createElement(LocationPage));
        assert.equal(screen.queryByRole('button', {name: 'Actions...'}), null);
    });

    it('closes the parent dialog when navigating to another location', () => {
        const view = render(React.createElement(LocationPage));
        fireEvent.click(screen.getByRole('button', {name: 'Parent Location'}));
        assert.ok(screen.getByRole('dialog', {name: 'Change Parent Dialog'}));

        locationId = 'location-2';
        setLoadedResponses();
        view.rerender(React.createElement(LocationPage));

        assert.equal(screen.queryByRole('dialog', {name: 'Change Parent Dialog'}), null);
    });

    it('prints one small location label from the Quick Tag action', async () => {
        const location = parentResponse.data.archive_location_by_id;
        render(React.createElement(LocationPage));

        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Quick Tag (print 1 label)'}));
            await Promise.resolve();
        });

        assert.deepEqual(printLabelCalls, [[location, locationLabelTemplate, {copies: 1}]]);
        assert.deepEqual(toastMessages, [{type: 'success', description: 'Printed label for Storage Room'}]);
    });

    it('passes saved nullable label fields through unchanged when printing', async () => {
        const location = parentResponse.data.archive_location_by_id;
        location.name = null;
        location.slug = null;
        location.type = null;
        render(React.createElement(LocationPage));

        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Quick Tag (print 1 label)'}));
            await Promise.resolve();
        });

        assert.strictEqual(printLabelCalls[0][0], location);
        assert.equal(printLabelCalls[0][0].name, null);
        assert.equal(printLabelCalls[0][0].slug, null);
        assert.equal(printLabelCalls[0][0].type, null);
    });

    it('shows an error when Quick Tag is selected without a connected printer', async () => {
        printerConnected = false;
        render(React.createElement(LocationPage));

        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Quick Tag (print 1 label)'}));
            await Promise.resolve();
        });

        assert.deepEqual(printLabelCalls, []);
        assert.deepEqual(toastMessages, [{
            type: 'error',
            description: 'Printer is not connected. Please connect via printer settings.',
        }]);
    });

    it('shows an error when Quick Tag printing fails or rejects', async () => {
        render(React.createElement(LocationPage));

        printLabelBehavior = async () => false;
        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Quick Tag (print 1 label)'}));
            await Promise.resolve();
        });
        assert.deepEqual(toastMessages, [{type: 'error', description: 'Print job failed.'}]);

        toastMessages.length = 0;
        printLabelBehavior = async () => {
            throw new Error('Printer rejected job');
        };
        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Quick Tag (print 1 label)'}));
            await Promise.resolve();
        });
        assert.deepEqual(toastMessages, [{type: 'error', description: 'An error occurred while printing.'}]);
    });

    it('opens the label preview with the loaded location and template', () => {
        const location = parentResponse.data.archive_location_by_id;
        render(React.createElement(LocationPage));

        fireEvent.click(screen.getByRole('button', {name: 'Preview & Print...'}));

        assert.ok(screen.getByRole('dialog', {name: 'Location Label Preview'}));
        assert.strictEqual(previewProps.item, location);
        assert.strictEqual(previewProps.template, locationLabelTemplate);
        assert.equal(previewProps.open, true);
    });

    it('closes the label preview when navigating to another location', () => {
        const view = render(React.createElement(LocationPage));
        fireEvent.click(screen.getByRole('button', {name: 'Preview & Print...'}));
        assert.ok(screen.getByRole('dialog', {name: 'Location Label Preview'}));

        locationId = 'location-2';
        setLoadedResponses();
        view.rerender(React.createElement(LocationPage));

        assert.equal(screen.queryByRole('dialog', {name: 'Location Label Preview'}), null);
    });

    it('formats the location type in the info card', () => {
        parentResponse.data.archive_location_by_id.type = 'container';

        render(React.createElement(LocationPage));

        assert.ok(screen.getByText('Container'));
    });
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
        assert.ok(screen.getByRole('heading', {name: 'Has Products...'}));
        assert.equal(screen.queryByRole('heading', {name: 'Contains...'}), null);
        const loadingStatus = screen.getByRole('status', {name: 'Loading contained products'});
        assert.ok(loadingStatus.querySelectorAll('[data-slot="skeleton"]').length > 0);
        assert.equal(screen.queryByTestId('products-table'), null);
    });

    it('hides both contained sections when they have no entries', () => {
        setLoadedResponses({children: [], childCount: null, products: [], productCount: null});

        render(React.createElement(LocationPage));

        assert.equal(screen.queryByRole('heading', {name: 'Contains...'}), null);
        assert.equal(screen.queryByRole('heading', {name: 'Has Products...'}), null);
    });

    it('keeps each section visible when its count indicates entries on another page', () => {
        setLoadedResponses({children: [], childCount: 3, products: [], productCount: 5});

        render(React.createElement(LocationPage));

        assert.ok(screen.getByRole('heading', {name: 'Contains...'}));
        assert.ok(screen.getByRole('heading', {name: 'Has Products...'}));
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
        assert.ok(screen.getByRole('heading', {name: 'Has Products...'}));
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
        assert.equal(screen.queryByRole('heading', {name: 'Has Products...'}), null);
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
        assert.equal(screen.queryByRole('heading', {name: 'Has Products...'}), null);
    });

    it('keeps the child locations section visible when loading fails', () => {
        setLoadedResponses({children: [], childCount: null, products: [], productCount: null});
        childrenResponse = {data: undefined, loading: false, error: new Error('Network unavailable')};

        render(React.createElement(LocationPage));

        assert.ok(screen.getByRole('heading', {name: 'Contains...'}));
        assert.match(screen.getByRole('alert').textContent, /Unable to load contained locations: Network unavailable/);
        assert.equal(screen.queryByRole('heading', {name: 'Has Products...'}), null);
    });

    it('reports product errors without hiding location details or child locations', () => {
        setLoadedResponses({children: [], childCount: null});
        productsResponse = {data: undefined, loading: true, error: new Error('Network unavailable')};

        render(React.createElement(LocationPage));

        assert.ok(screen.getByRole('heading', {name: 'Storage Room'}));
        assert.ok(screen.getByRole('heading', {name: 'Has Products...'}));
        assert.equal(screen.queryByRole('heading', {name: 'Contains...'}), null);
        assert.match(screen.getByRole('alert').textContent, /Unable to load contained products: Network unavailable/);
        assert.equal(screen.queryByRole('status', {name: 'Loading contained products'}), null);
        assert.equal(screen.queryByTestId('products-table'), null);
    });
});