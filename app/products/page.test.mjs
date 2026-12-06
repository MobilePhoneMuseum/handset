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
const selectionResetCompiled = typescript.transpileModule(
    await readFile(new URL('../../components/data-table-selection-reset.tsx', import.meta.url), 'utf8'),
    {
        compilerOptions: {
            esModuleInterop: true,
            module: typescript.ModuleKind.CommonJS,
            target: typescript.ScriptTarget.ES2020
        }
    },
).outputText;
// The real selection reset, so the tests below cover when it clears the selection.
const selectionResetModule = {exports: {}};
new Function('require', 'module', 'exports', selectionResetCompiled)(
    (specifier) => (specifier === 'react' ? React : {}), selectionResetModule, selectionResetModule.exports);

const dom = new JSDOM('<!doctype html><html><body></body></html>', {url: 'http://localhost'});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.Node = dom.window.Node;
globalThis.MutationObserver = dom.window.MutationObserver;
Object.defineProperty(globalThis, 'navigator', {value: dom.window.navigator, configurable: true});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const {cleanup, fireEvent, render, screen} = await import('@testing-library/react');
const listUrlState = await loadListUrlState();
const initialProducts = [{id: 'product-1'}, {id: 'product-2'}];
const replacementProducts = [{id: 'product-3'}];
const emptyResult = {data: {product: [], product_aggregated: []}, loading: false};
let queryResult = emptyResult;
let clearSelectionCalls = 0;
let dialogProps;
let dataTableProps;
let resetRowSelectionCalls = 0;
const mockTable = {
    resetRowSelection: () => {
        resetRowSelectionCalls += 1;
    },
};

function MockDataTableToolbar({onStatusChange}) {
    return React.createElement('button', {type: 'button', onClick: () => onStatusChange('draft')}, 'Filter drafts');
}

function MockDataTable(props) {
    const {renderBatchActions, toolbar} = props;
    dataTableProps = props;
    const [selectedProducts, setSelectedProducts] = React.useState(initialProducts);
    const clearSelection = () => {
        clearSelectionCalls += 1;
        setSelectedProducts([]);
    };

    return React.createElement('div', null,
        toolbar?.({...mockTable}),
        React.createElement('output', {'data-testid': 'selection'}, selectedProducts.map((product) => product.id).join(',')),
        React.createElement('button', {
            type: 'button',
            onClick: () => setSelectedProducts(replacementProducts),
        }, 'Change table selection'),
        selectedProducts.length > 0 && renderBatchActions(selectedProducts, clearSelection),
    );
}

function MockChangeProductLocationDialog(props) {
    dialogProps = props;
    if (!props.open) return null;
    return React.createElement('div', {'data-testid': 'location-dialog'},
        React.createElement('button', {
            type: 'button',
            onClick: () => props.onOpenChange(false)
        }, 'Cancel location change'),
        React.createElement('button', {
            type: 'button',
            onClick: () => props.onLocationChanged()
        }, 'Complete location change'),
    );
}

function MockButton({children, onClick, disabled}) {
    return React.createElement('button', {type: 'button', onClick, disabled}, children);
}

const pageModule = {exports: {}};
new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier === '@/lib/sort-fields') return require('../../lib/sort-fields.ts');
        if (specifier === '@/components/data-table-selection-reset') return selectionResetModule.exports;
        if (specifier === '@/lib/printer/batch-print-labels') return require('../../lib/printer/batch-print-labels.ts');
        if (specifier === 'next/navigation') return {useSearchParams: listUrlState.useSearchParams};
        if (specifier === '@/hooks/use-list-url-state') return {useListUrlState: listUrlState.useListUrlState};
        if (specifier === '@/lib/list-url-state') return {};
        if (specifier === '@/components/query-error') return {QueryError: ({subject}) => React.createElement('p', {role: 'alert'}, `Unable to load ${subject}`)};
        if (specifier === 'next/link') return ({children}) => children;
        if (specifier === '@/components/data-table') return {DataTable: MockDataTable};
        if (specifier === '@/components/data-table-toolbar') return {DataTableToolbar: MockDataTableToolbar};
        if (specifier === '@apollo/client/react') {
            return {useQuery: () => queryResult};
        }
        if (specifier === '@/components/page-headbar') return function MockPageHeadbar({children}) {
            return React.createElement('div', null, children);
        };
        if (specifier === '@/components/ui/button') return {Button: MockButton};
        if (specifier === '@hugeicons/react') return {HugeiconsIcon: () => null};
        if (specifier === '@hugeicons/core-free-icons') return new Proxy({}, {get: (_target, name) => ({name})});
        if (specifier === '@/types/gql') return {gql: () => ({})};
        if (specifier === '@/hooks/use-printer') {
            return {
                usePrinter: () => ({
                    isConnected: true,
                    isPrinting: false,
                    printBatchLabels: async () => ({success: 0, failed: 0})
                })
            };
        }
        if (specifier === '@/components/ui/toast') return {
            toast: {
                add: () => {
                }
            }
        };
        if (specifier === '@/app/products/columns') return {columns: []};
        if (specifier === '@/app/products/product-filter') return {buildProductFilter: () => undefined};
        if (specifier === '@/lib/location-slug') return {shortUrlHost: 'i.mpm.ax'};
        if (specifier === '@/lib/printer/label-templates') return {productLabelTemplate: {}};
        if (specifier === '@/components/products/change-product-location-dialog') {
            return {ChangeProductLocationDialog: MockChangeProductLocationDialog};
        }
        throw new Error(`Unexpected Products page dependency: ${specifier}`);
    },
    pageModule,
    pageModule.exports,
);

const {default: Page} = pageModule.exports;

afterEach(() => {
    cleanup();
    listUrlState.setUrl('/');
    queryResult = emptyResult;
    clearSelectionCalls = 0;
    dialogProps = undefined;
    dataTableProps = undefined;
    resetRowSelectionCalls = 0;
});

describe('Products list', () => {
    it('shows when the products cannot be loaded', () => {
        queryResult = {
            data: undefined,
            loading: false,
            error: new Error('Response not successful'),
            refetch: () => undefined
        };
        render(React.createElement(Page));
        assert.equal(screen.getByRole('alert').textContent, 'Unable to load products');
    });

    it('restores the status filter and page from the URL', () => {
        listUrlState.setUrl('/products?status=draft&page=3');
        render(React.createElement(Page));
        assert.deepEqual(dataTableProps.pagination, {pageIndex: 2, pageSize: 20});
    });
});

describe('Products table selection', () => {
    it('keys rows by product ID', () => {
        render(React.createElement(Page));
        assert.equal(dataTableProps.getRowId({id: 'product-42'}), 'product-42');
    });

    it('clears row selection when the visible product set changes', () => {
        render(React.createElement(Page));
        const initialResets = resetRowSelectionCalls;

        fireEvent.click(screen.getByRole('button', {name: 'Filter drafts'}));
        assert.equal(resetRowSelectionCalls, initialResets + 1);

        React.act(() => dataTableProps.onPaginationChange({pageIndex: 3, pageSize: 20}));
        assert.equal(resetRowSelectionCalls, initialResets + 2);

        React.act(() => dataTableProps.onSortingChange([{id: 'imei', desc: true}]));
        assert.equal(resetRowSelectionCalls, initialResets + 3);
    });

    it('does not clear row selection on unrelated re-renders', () => {
        render(React.createElement(Page));
        const initialResets = resetRowSelectionCalls;

        fireEvent.click(screen.getByRole('button', {name: /set location/i}));
        fireEvent.click(screen.getByRole('button', {name: 'Cancel location change'}));
        assert.equal(resetRowSelectionCalls, initialResets);
    });
});

describe('Products batch location action', () => {
    it('opens the dialog with a snapshot of selected product IDs and no current location', () => {
        render(React.createElement(Page));
        fireEvent.click(screen.getByRole('button', {name: /set location/i}));

        assert.ok(screen.getByTestId('location-dialog'));
        assert.equal(dialogProps.open, true);
        assert.deepEqual(dialogProps.productIds, ['product-1', 'product-2']);
        assert.equal(dialogProps.currentLocation, undefined);
        assert.equal(clearSelectionCalls, 0);

        fireEvent.click(screen.getByRole('button', {name: 'Change table selection'}));
        assert.equal(screen.getByTestId('selection').textContent, 'product-3');
        assert.deepEqual(dialogProps.productIds, ['product-1', 'product-2']);
    });

    it('clears the table selection after the location change completes', () => {
        render(React.createElement(Page));
        fireEvent.click(screen.getByRole('button', {name: /set location/i}));
        assert.equal(clearSelectionCalls, 0);

        fireEvent.click(screen.getByRole('button', {name: 'Complete location change'}));
        assert.equal(clearSelectionCalls, 1);
        assert.equal(screen.getByTestId('selection').textContent, '');
    });

    it('does not clear selection on cancel and reopens with the latest selection', () => {
        render(React.createElement(Page));
        fireEvent.click(screen.getByRole('button', {name: /set location/i}));
        fireEvent.click(screen.getByRole('button', {name: 'Cancel location change'}));

        assert.equal(screen.queryByTestId('location-dialog'), null);
        assert.equal(clearSelectionCalls, 0);
        assert.equal(screen.getByTestId('selection').textContent, 'product-1,product-2');

        fireEvent.click(screen.getByRole('button', {name: 'Change table selection'}));
        fireEvent.click(screen.getByRole('button', {name: /set location/i}));
        assert.ok(screen.getByTestId('location-dialog'));
        assert.equal(dialogProps.open, true);
        assert.deepEqual(dialogProps.productIds, ['product-3']);
        assert.equal(dialogProps.currentLocation, undefined);
        assert.equal(clearSelectionCalls, 0);
    });
});