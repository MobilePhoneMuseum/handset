import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, describe, it} from 'node:test';
import typescript from 'typescript';
import {loadListUrlState} from '../../hooks/list-url-state-test-support.mjs';

const require = createRequire(import.meta.url);
const React = require('react');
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

const {act, cleanup, fireEvent, render, screen} = await import('@testing-library/react');
const listUrlState = await loadListUrlState();
const queryCalls = [];
const treeActiveStates = [];
const printerCalls = [];
const toastMessages = [];
const locationRows = [
    {id: 'location-1', name: 'Gallery'},
    {id: 'location-2', name: 'Archive'},
];
const locationLabelTemplate = {};
let batchPrintResult = {success: 1, failed: 0};
let batchPrintError = null;
const printerMock = {
    isConnected: true,
    isPrinting: false,
    printBatchLabels: async (...args) => {
        printerCalls.push(args);
        if (batchPrintError) throw batchPrintError;
        return batchPrintResult;
    },
};
const toggleGroupContext = React.createContext(null);

function MockDataTable({data, getRowId, pagination, onPaginationChange, onSortingChange, toolbar, renderBatchActions}) {
    const [selectedLocations, setSelectedLocations] = React.useState([]);
    const clearSelection = () => setSelectedLocations([]);
    return React.createElement(
        'div',
        {'data-testid': 'data-table'},
        toolbar({}),
        React.createElement('output', {'data-testid': 'row-ids'}, JSON.stringify(data.map((location, index) => (
            getRowId ? getRowId(location, index) : String(index)
        )))),
        React.createElement('output', {'data-testid': 'selected-location-count'}, String(selectedLocations.length)),
        React.createElement('button', {
            type: 'button',
            onClick: () => setSelectedLocations(data),
        }, 'Select locations'),
        selectedLocations.length > 0 && renderBatchActions?.(selectedLocations, clearSelection),
        React.createElement('output', {'data-testid': 'table-page'}, String(pagination.pageIndex)),
        React.createElement('button', {
            type: 'button',
            onClick: () => onPaginationChange((current) => ({...current, pageIndex: current.pageIndex + 1})),
        }, 'Next table page'),
        React.createElement('button', {
            type: 'button',
            onClick: () => onSortingChange([{id: 'status', desc: true}]),
        }, 'Sort by status'),
    );
}

MockDataTable.displayName = 'MockDataTable';

function MockDataTableToolbar({
                                  searchPlaceholder,
                                  searchValue,
                                  onSearchChange,
                                  statusValue,
                                  onStatusChange,
                                  statusOptions,
                                  onReset
                              }) {
    return React.createElement(
        'div',
        null,
        React.createElement('input', {
            type: 'search',
            'aria-label': searchPlaceholder,
            value: searchValue,
            onChange: (event) => onSearchChange(event.target.value),
        }),
        React.createElement('select', {
            'aria-label': 'Status filter',
            value: statusValue,
            onChange: (event) => onStatusChange(event.target.value),
        }, statusOptions.map((option) => React.createElement('option', {
            key: option.value,
            value: option.value
        }, option.label))),
        React.createElement('button', {type: 'button', onClick: onReset}, 'Reset filters'),
    );
}

MockDataTableToolbar.displayName = 'MockDataTableToolbar';

function MockToggleGroup({value, onValueChange, children, ...props}) {
    return React.createElement(
        toggleGroupContext.Provider,
        {value: {selected: value, onValueChange}},
        React.createElement('div', {'role': 'group', ...props}, children),
    );
}

MockToggleGroup.displayName = 'MockToggleGroup';

function MockToggleGroupItem({value, children, ...props}) {
    const group = React.useContext(toggleGroupContext);
    return React.createElement('button', {
        type: 'button',
        'aria-pressed': group.selected.includes(value),
        ...props,
        onClick: () => group.onValueChange(group.selected.includes(value) ? [] : [value]),
    }, children);
}

MockToggleGroupItem.displayName = 'MockToggleGroupItem';

function MockLocationTree({active}) {
    treeActiveStates.push(active);
    return React.createElement('div', {'data-testid': 'location-tree', 'data-active': String(active)});
}

MockLocationTree.displayName = 'MockLocationTree';

function MockPageHeadbar({title, children}) {
    return React.createElement('div', null, React.createElement('h1', null, title), children);
}

MockPageHeadbar.displayName = 'MockPageHeadbar';

function MockHugeiconsIcon() {
    return React.createElement('span');
}

MockHugeiconsIcon.displayName = 'MockHugeiconsIcon';

function MockNextLink({href, children, ...props}) {
    return React.createElement('a', {href, ...props}, children);
}

MockNextLink.displayName = 'MockNextLink';

const pageModule = {exports: {}};
new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier === '@/lib/printer/quick-print') return require('../../lib/printer/quick-print.ts');
        if (specifier === '@/lib/sort-fields') return require('../../lib/sort-fields.ts');
        if (specifier === 'next/navigation') return {useSearchParams: listUrlState.useSearchParams};
        if (specifier === '@/hooks/use-list-url-state') return {useListUrlState: listUrlState.useListUrlState};
        if (specifier === '@/lib/list-url-state') return {};
        if (specifier === '@/components/query-error') return {QueryError: ({subject}) => React.createElement('p', {role: 'alert'}, `Unable to load ${subject}`)};
        if (specifier === 'next/link') return MockNextLink;
        if (specifier === '@apollo/client/react') {
            return {
                useQuery: (_query, options) => {
                    queryCalls.push(options);
                    return {
                        data: {
                            archive_location: locationRows,
                            archive_location_aggregated: [{count: {id: 0}}],
                        },
                        loading: false,
                        error: null,
                    };
                },
            };
        }
        if (specifier === '@/components/data-table') return {DataTable: MockDataTable};
        if (specifier === '@/components/data-table-toolbar') return {DataTableToolbar: MockDataTableToolbar};
        if (specifier === '@/hooks/use-printer') return {usePrinter: () => printerMock};
        if (specifier === '@/components/ui/toast') {
            return {toast: {add: (message) => toastMessages.push(message)}};
        }
        if (specifier === '@/lib/printer/label-templates') return {locationLabelTemplate};
        if (specifier === '@/components/page-headbar') return MockPageHeadbar;
        if (specifier === '@/components/ui/button') {
            return {
                Button: ({children, render, nativeButton, ...props}) => {
                    if (render) return React.cloneElement(render, {
                        ...props,
                        'data-native-button': String(nativeButton)
                    }, children);
                    return React.createElement('button', props, children);
                },
            };
        }
        if (specifier === '@hugeicons/react') return {HugeiconsIcon: MockHugeiconsIcon};
        if (specifier === '@hugeicons/core-free-icons') return {
            LandPlotIcon: {name: 'land-plot'},
            Loading03Icon: {name: 'loading'},
            PrinterIcon: {name: 'printer'},
            WandSparkles: {name: 'wand-sparkles'},
        };
        if (specifier === '@/components/ui/toggle-group') {
            return {ToggleGroup: MockToggleGroup, ToggleGroupItem: MockToggleGroupItem};
        }
        if (specifier === './location-queries') {
            return {
                LOCATION_LIST_QUERY: {},
                buildLocationFilterVariables(parentId, search, status) {
                    const hasGlobalFilters = Boolean(search.trim() || status !== 'all');
                    const filters = [];
                    if (!hasGlobalFilters) {
                        filters.push(parentId
                            ? {location: {id: {_eq: parentId}}}
                            : {location: {id: {_null: true}}});
                    }
                    if (status !== 'all') filters.push({status: {_eq: status}});
                    if (filters.length === 0) return undefined;
                    return filters.length === 1 ? filters[0] : {_and: filters};
                },
            };
        }
        if (specifier === './columns') return {createLocationColumns: () => []};
        if (specifier === './location-tree') return {LocationTree: MockLocationTree};
        throw new Error(`Unexpected Locations page dependency: ${specifier}`);
    },
    pageModule,
    pageModule.exports,
);

const {default: Page} = pageModule.exports;

afterEach(() => {
    cleanup();
    listUrlState.setUrl('/');
    queryCalls.length = 0;
    treeActiveStates.length = 0;
    printerCalls.length = 0;
    toastMessages.length = 0;
    printerMock.isConnected = true;
    printerMock.isPrinting = false;
    batchPrintResult = {success: 1, failed: 0};
    batchPrintError = null;
});

describe('Locations list and tree modes', () => {
    it('links to the new location form from the page header', () => {
        render(React.createElement(Page));

        assert.equal(screen.getByRole('link', {name: 'Create New'}).getAttribute('href'), '/locations/new');
        assert.equal(screen.getByRole('link', {name: 'Create New'}).querySelector('button'), null, 'the link is not wrapped around a button');
        assert.equal(screen.getByRole('link', {name: 'Create New'}).getAttribute('data-native-button'), 'false');
    });

    it('uses stable location IDs for server-paginated row selection', () => {
        render(React.createElement(Page));

        assert.deepEqual(JSON.parse(screen.getByTestId('row-ids').textContent), ['location-1', 'location-2']);
    });

    it('prints selected location labels and clears selection after partial success', async () => {
        batchPrintResult = {success: 1, failed: 1};
        render(React.createElement(Page));

        fireEvent.click(screen.getByRole('button', {name: 'Select locations'}));
        assert.equal(screen.getByTestId('selected-location-count').textContent, '2');

        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Print 2 Labels'}));
        });

        assert.equal(printerCalls.length, 1);
        assert.deepEqual(printerCalls[0][0], locationRows);
        assert.equal(printerCalls[0][1], locationLabelTemplate);
        assert.equal(screen.getByTestId('selected-location-count').textContent, '0');
        assert.deepEqual(toastMessages.map(({type, description}) => ({type, description})), [
            {type: 'loading', description: 'Printing 2 labels...'},
            {type: 'warning', description: 'Printed 1 label (1 failed).'},
        ]);
    });

    it('keeps selection and reports disconnected, failed, and thrown print jobs', async () => {
        printerMock.isConnected = false;
        const {rerender} = render(React.createElement(Page));
        fireEvent.click(screen.getByRole('button', {name: 'Select locations'}));

        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Print 2 Labels'}));
        });
        assert.equal(printerCalls.length, 0);
        assert.equal(screen.getByTestId('selected-location-count').textContent, '2');
        assert.match(toastMessages.at(-1).description, /Printer is not connected/);

        printerMock.isConnected = true;
        rerender(React.createElement(Page));
        batchPrintResult = {success: 0, failed: 2};
        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Print 2 Labels'}));
        });
        assert.equal(screen.getByTestId('selected-location-count').textContent, '2');
        assert.equal(toastMessages.at(-1).description, 'Batch printing failed. Please check printer connection.');

        batchPrintError = new Error('test failure');
        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Print 2 Labels'}));
        });
        assert.equal(screen.getByTestId('selected-location-count').textContent, '2');
        assert.equal(toastMessages.at(-1).description, 'An error occurred during batch printing.');
    });

    it('disables batch printing and selection clearing while a print job is active', () => {
        printerMock.isPrinting = true;
        render(React.createElement(Page));
        fireEvent.click(screen.getByRole('button', {name: 'Select locations'}));

        assert.equal(screen.getByRole('button', {name: 'Print 2 Labels'}).disabled, true);
        assert.equal(screen.getByRole('button', {name: 'Deselect All'}).disabled, true);
    });

    it('retains list filters, sorting, and pagination across tree switches and ignores empty selection', async () => {
        render(React.createElement(Page));
        assert.equal(queryCalls.at(-1).skip, false);

        fireEvent.change(screen.getByRole('searchbox', {name: 'Search locations...'}), {
            target: {value: 'camera'},
        });
        fireEvent.change(screen.getByRole('combobox', {name: 'Status filter'}), {
            target: {value: 'draft'},
        });
        fireEvent.click(screen.getByRole('button', {name: 'Sort by status'}));
        fireEvent.click(screen.getByRole('button', {name: 'Next table page'}));
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 400));
        });

        const listQuery = queryCalls.at(-1);
        assert.equal(listQuery.skip, false);
        assert.equal(listQuery.variables.page, 2);
        assert.equal(listQuery.variables.search, 'camera');
        assert.deepEqual(listQuery.variables.filter, {status: {_eq: 'draft'}});
        assert.deepEqual(listQuery.variables.sort, ['-status', 'id']);

        fireEvent.click(screen.getByRole('button', {name: 'Tree'}));
        assert.equal(queryCalls.at(-1).skip, true, 'the list query is skipped in tree mode');
        assert.equal(treeActiveStates.at(-1), true);
        assert.match(screen.getByText(/unfiltered, root-reachable hierarchy/).textContent, /global search and status filters/);
        assert.equal(document.querySelector('[aria-label="Search locations..."]').value, 'camera');
        assert.equal(document.querySelector('[aria-label="Status filter"]').value, 'draft');

        fireEvent.click(screen.getByRole('button', {name: 'Tree'}));
        assert.equal(screen.getByRole('button', {name: 'Tree'}).getAttribute('aria-pressed'), 'true');
        assert.equal(queryCalls.at(-1).skip, true, 'reselecting the active mode does not clear the selection');

        fireEvent.click(screen.getByRole('button', {name: 'List'}));
        const restoredListQuery = queryCalls.at(-1);
        assert.equal(restoredListQuery.skip, false);
        assert.equal(restoredListQuery.variables.page, 2);
        assert.equal(restoredListQuery.variables.search, 'camera');
        assert.deepEqual(restoredListQuery.variables.filter, {status: {_eq: 'draft'}});
        assert.deepEqual(restoredListQuery.variables.sort, ['-status', 'id']);
        assert.equal(treeActiveStates.at(-1), false);
    });
});