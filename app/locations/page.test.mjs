import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, describe, it} from 'node:test';
import typescript from 'typescript';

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
const queryCalls = [];
const treeActiveStates = [];
const toggleGroupContext = React.createContext(null);

function MockDataTable({pagination, onPaginationChange, onSortingChange, toolbar}) {
    return React.createElement(
        'div',
        {'data-testid': 'data-table'},
        toolbar({}),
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

function MockPageHeadbar({title}) {
    return React.createElement('h1', null, title);
}

MockPageHeadbar.displayName = 'MockPageHeadbar';

function MockHugeiconsIcon() {
    return React.createElement('span');
}

MockHugeiconsIcon.displayName = 'MockHugeiconsIcon';

const pageModule = {exports: {}};
new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier === '@apollo/client/react') {
            return {
                useQuery: (_query, options) => {
                    queryCalls.push(options);
                    return {
                        data: {
                            archive_location: [],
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
        if (specifier === '@/components/page-headbar') return MockPageHeadbar;
        if (specifier === '@hugeicons/react') return {HugeiconsIcon: MockHugeiconsIcon};
        if (specifier === '@hugeicons/core-free-icons') return {LandPlotIcon: {name: 'land-plot'}};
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
    queryCalls.length = 0;
    treeActiveStates.length = 0;
});

describe('Locations list and tree modes', () => {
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