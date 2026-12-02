import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, beforeEach, describe, it} from 'node:test';
import typescript from 'typescript';

const require = createRequire(import.meta.url);
const React = require('react');
const compile = (source) => typescript.transpileModule(source, {
    compilerOptions: {
        esModuleInterop: true,
        jsx: typescript.JsxEmit.ReactJSX,
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020,
    },
}).outputText;
const compiled = compile(await readFile(new URL('./location-audit.tsx', import.meta.url), 'utf8'));
const scanActionBarCompiled = compile(await readFile(new URL('../scan/scan-action-bar.tsx', import.meta.url), 'utf8'));
const dom = new JSDOM('<!doctype html><html><body></body></html>', {url: 'http://localhost/location/20/audit'});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.MutationObserver = dom.window.MutationObserver;
Object.defineProperty(globalThis, 'navigator', {value: dom.window.navigator, configurable: true});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const {act, cleanup, fireEvent, render, screen, within} = await import('@testing-library/react');
const apolloClient = {name: 'Apollo client'};
const product = (id, imei, location = {id: '20', name: 'Shelf B', slug: null, type: null}) => ({
    id,
    status: 'published',
    imei,
    description: `Description ${id}`,
    location,
    model_id: {id: `m${id}`, name: `Model ${id}`, display_name: null, brand_id: null},
});
const shelf = {id: '20', name: 'Shelf B', type: 'shelf', slug: null, location: null};
const expected = [product('1', '356938035643809'), product('2', 'SN-ABC123')];
const elsewhere = product('3', '490154203237518', {id: '30', name: 'Shelf C', slug: null, type: null});
const locationQuery = {name: 'LOCATION_PARENT_QUERY'};
const productsQuery = {name: 'LOCATION_AUDIT_PRODUCTS_QUERY'};
const changeLocationsMutation = {name: 'CHANGE_PRODUCT_LOCATIONS'};
let queryResults;
let productLookupCalls;
let productLookupHandler;
let mutationCalls;
let mutationHandler;
let invalidationCalls;
let toastCalls;
let lockCalls;
let leavePending;

const AlertDialogContext = React.createContext(() => undefined);

function loadModule(code, requireMock) {
    const loaded = {exports: {}};
    new Function('require', 'module', 'exports', code)(requireMock, loaded, loaded.exports);
    return loaded.exports;
}

let scanActionBarModule;
const requireMock = (specifier) => {
    if (specifier === 'react') return React;
    if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
    if (specifier === 'next/link') {
        return {
            __esModule: true,
            default: ({href, children, ...props}) => React.createElement('a', {href, ...props}, children)
        };
    }
    if (specifier === '@apollo/client/react') {
        return {
            useApolloClient: () => apolloClient,
            useQuery: (document) => queryResults.get(document),
            useMutation: () => [async (options) => {
                mutationCalls.push(options.variables);
                return mutationHandler(options.variables);
            }],
        };
    }
    if (specifier === '@/components/page-headbar') {
        return {
            __esModule: true,
            default: ({
                          title,
                          children
                      }) => React.createElement('div', null, React.createElement('h1', null, title), children),
        };
    }
    if (specifier === '@/components/ui/button') {
        return {
            Button: ({children, variant, ...props}) => React.createElement('button', {
                ...props,
                'data-variant': variant
            }, children)
        };
    }
    if (specifier === '@/components/ui/alert-dialog') {
        return {
            AlertDialog: ({open, onOpenChange, children}) => open
                ? React.createElement(AlertDialogContext.Provider, {value: onOpenChange}, children)
                : null,
            AlertDialogContent: ({children}) => React.createElement('section', {role: 'alertdialog'}, children),
            AlertDialogHeader: ({children}) => React.createElement('header', null, children),
            AlertDialogTitle: ({children}) => React.createElement('h2', null, children),
            AlertDialogDescription: ({children}) => React.createElement('p', null, children),
            AlertDialogFooter: ({children}) => React.createElement('div', null, children),
            AlertDialogCancel: ({children, ...props}) => {
                const onOpenChange = React.useContext(AlertDialogContext);
                return React.createElement('button', {
                    ...props,
                    type: 'button',
                    onClick: () => onOpenChange(false)
                }, children);
            },
        };
    }
    if (specifier === '@/components/ui/table') {
        const element = (tag) => {
            const Element = ({children, ...props}) => React.createElement(tag, props, children);
            Element.displayName = tag;
            return Element;
        };
        return {
            Table: element('table'),
            TableHeader: element('thead'),
            TableBody: element('tbody'),
            TableRow: element('tr'),
            TableHead: element('th'),
            TableCell: element('td'),
        };
    }
    if (specifier === '@/components/ui/field') {
        return {
            Field: ({children, ...props}) => React.createElement('div', {role: 'group', ...props}, children),
            FieldError: ({children, ...props}) => React.createElement('div', props, children),
            FieldLabel: ({children, ...props}) => React.createElement('label', props, children),
        };
    }
    if (specifier === '@/components/ui/input') return {Input: (props) => React.createElement('input', props)};
    if (specifier === '@/components/ui/tooltip') {
        return {
            Tooltip: ({children}) => React.createElement(React.Fragment, null, children),
            TooltipContent: ({children}) => React.createElement('div', {role: 'tooltip'}, children),
            TooltipTrigger: ({children, render}) => render
                ? React.cloneElement(render, {}, children)
                : React.createElement(React.Fragment, null, children),
        };
    }
    if (specifier === '@/components/ui/toast') return {toast: {add: (toast) => toastCalls.push(toast)}};
    if (specifier === '@/components/products/product-summary-card') {
        return {getProductTitle: (item) => `Product ${item.id}`};
    }
    if (specifier === '@/components/locations/location-summary-card') {
        return {getLocationTitle: (item) => item.name?.trim() || `Unnamed location (${item.id})`};
    }
    if (specifier === '@/components/scan/scan-action-bar') {
        scanActionBarModule ??= loadModule(scanActionBarCompiled, requireMock);
        return scanActionBarModule;
    }
    if (specifier === '@/app/locations/location-queries') {
        return {LOCATION_PARENT_QUERY: locationQuery, LOCATION_AUDIT_PRODUCTS_QUERY: productsQuery};
    }
    if (specifier === '@/app/quick-scan/queries') {
        return {
            lookupScannedProduct: (...args) => {
                productLookupCalls.push(args);
                return productLookupHandler(...args);
            },
        };
    }
    if (specifier === '@/app/products/change-product-location') return {CHANGE_PRODUCT_LOCATIONS: changeLocationsMutation};
    if (specifier === '@/lib/audit') return require('../../lib/audit.ts');
    if (specifier === '@/lib/apollo/product-cache') {
        return {
            invalidateProductCache: async (...args) => {
                invalidationCalls.push(args);
                return true;
            },
        };
    }
    if (specifier === '@/lib/location-slug') return {shortUrlHost: 'i.mpm.ax', product_slug: 'i.mpm.ax/pr/'};
    if (specifier === '@/lib/product-location-errors') return require('../../lib/product-location-errors.ts');
    if (specifier === '@/lib/scan-code') return require('../../lib/scan-code.ts');
    if (specifier === '@/hooks/use-navigation-lock') {
        return {
            useNavigationLock: (active, fallbackHref) => ({
                leavePending,
                requestLeave: (href) => lockCalls.push(['requestLeave', href]),
                stay: () => lockCalls.push(['stay']),
                leave: () => lockCalls.push(['leave', fallbackHref]),
                release: (href) => lockCalls.push(['release', href]),
            }),
        };
    }
    if (specifier === '@hugeicons/react') return {HugeiconsIcon: () => null};
    if (specifier === '@hugeicons/core-free-icons') return {};
    throw new Error(`Unexpected dependency: ${specifier}`);
};

const {LocationAudit} = loadModule(compiled, requireMock);

async function scan(value) {
    fireEvent.change(screen.getByRole('textbox'), {target: {value}});
    await act(async () => {
        fireEvent.submit(screen.getByRole('textbox').closest('form'));
        await new Promise((resolve) => setTimeout(resolve, 0));
    });
}

async function clickAndFlush(name) {
    await act(async () => {
        fireEvent.click(screen.getByRole('button', {name}));
        await new Promise((resolve) => setTimeout(resolve, 0));
    });
}

// The Present cell reads as its icon's label; the other cells as their text.
function tableRows() {
    return [...document.querySelectorAll('tbody tr')].map((row) => [...row.querySelectorAll('td')].map((cell) =>
        cell.querySelector('[role="img"]')?.getAttribute('aria-label') ?? cell.textContent));
}

function presentTooltips() {
    return [...document.querySelectorAll('tbody [role="tooltip"]')].map((tooltip) => tooltip.textContent);
}

describe('LocationAudit', {concurrency: false}, () => {
    beforeEach(() => {
        queryResults = new Map([
            [locationQuery, {loading: false, data: {archive_location_by_id: shelf}}],
            [productsQuery, {loading: false, data: {archive_location_by_id: {id: '20', contains_products: expected}}}],
        ]);
        productLookupCalls = [];
        productLookupHandler = async (_client, lookup) => lookup.id === '3' || lookup.imei === elsewhere.imei ? elsewhere : null;
        mutationCalls = [];
        mutationHandler = async (variables) => ({data: {update_product_items: variables.ids.map((id) => ({id}))}});
        invalidationCalls = [];
        toastCalls = [];
        lockCalls = [];
        leavePending = false;
    });

    afterEach(() => cleanup());

    it('lists every product at the location as not present', () => {
        render(React.createElement(LocationAudit, {locationId: '20'}));
        assert.ok(screen.getByRole('heading', {name: 'Audit: shelf - Shelf B'}));
        assert.deepEqual(tableRows(), [
            ['Not Scanned', 'i.mpm.ax/pr/1', '356938035643809', 'Model 1', 'Description 1', 'Undo'],
            ['Not Scanned', 'i.mpm.ax/pr/2', 'SN-ABC123', 'Model 2', 'Description 2', 'Undo'],
        ]);
        assert.equal(screen.getByRole('link', {name: 'i.mpm.ax/pr/1'}).getAttribute('target'), '_blank');
        assert.equal(screen.getByRole('status').textContent, '0 of 2 confirmed present · 0 new');
    });

    it('explains each Present icon in a tooltip', async () => {
        render(React.createElement(LocationAudit, {locationId: '20'}));
        await scan('i.mpm.ax/pr/2');
        await scan('i.mpm.ax/pr/3');
        assert.deepEqual(presentTooltips(), [
            'Not Scanned. Completing the audit without scanning this will mark it as lost.',
            'Scanned. ',
            'New. This is currently marked as being located in Shelf C. Completing the audit will move it here.',
        ]);
    });

    it('shows when the location cannot be loaded', () => {
        queryResults.set(locationQuery, {loading: false, data: {archive_location_by_id: null}});
        render(React.createElement(LocationAudit, {locationId: '20'}));
        assert.match(screen.getByRole('alert').textContent, /missing or you do not have permission/);
        assert.equal(screen.queryByRole('textbox'), null);
    });

    it('marks listed products present by link or IMEI without looking them up', async () => {
        render(React.createElement(LocationAudit, {locationId: '20'}));
        await scan('i.mpm.ax/pr/1');
        await scan('sn-abc123');
        assert.deepEqual(tableRows().map((row) => row[0]), ['Scanned', 'Scanned']);
        assert.equal(productLookupCalls.length, 0);
        assert.equal(screen.getByRole('status').textContent, '2 of 2 confirmed present · 0 new');
    });

    it('warns when a product is scanned twice', async () => {
        render(React.createElement(LocationAudit, {locationId: '20'}));
        await scan('i.mpm.ax/pr/1');
        await scan('i.mpm.ax/pr/1');
        assert.deepEqual(toastCalls, [{type: 'warning', description: 'Product 1 has already been scanned.'}]);
    });

    it('undoes scans: new rows are removed, scanned rows go back to not scanned', async () => {
        render(React.createElement(LocationAudit, {locationId: '20'}));
        assert.equal(screen.getByRole('button', {name: 'Undo scan of 1'}).disabled, true);

        await scan('i.mpm.ax/pr/1');
        await scan('i.mpm.ax/pr/3');
        assert.deepEqual(tableRows().map((row) => row[0]), ['Scanned', 'Not Scanned', 'New']);
        assert.equal(screen.getByRole('button', {name: 'Undo scan of 1'}).disabled, false);

        await clickAndFlush('Undo scan of 3');
        assert.deepEqual(tableRows().map((row) => row[1]), ['i.mpm.ax/pr/1', 'i.mpm.ax/pr/2']);
        await clickAndFlush('Undo scan of 1');
        assert.deepEqual(tableRows().map((row) => row[0]), ['Not Scanned', 'Not Scanned']);
        assert.equal(screen.getByRole('button', {name: 'Undo scan of 1'}).disabled, true);
        assert.equal(screen.getByRole('status').textContent, '0 of 2 confirmed present · 0 new');
        assert.equal(document.activeElement, screen.getByRole('textbox'));
    });

    it('rejects location and asset scans', async () => {
        render(React.createElement(LocationAudit, {locationId: '20'}));
        for (const value of ['i.mpm.ax/loc/30', 'i.mpm.ax/a/5']) {
            await scan(value);
            assert.equal(screen.getByRole('alert').textContent, 'Only products can be scanned during an audit. Scan a product label or IMEI.');
        }
        assert.equal(productLookupCalls.length, 0);
    });

    it('adds products from elsewhere as new', async () => {
        render(React.createElement(LocationAudit, {locationId: '20'}));
        await scan(elsewhere.imei);
        assert.deepEqual(productLookupCalls, [[apolloClient, {imei: elsewhere.imei}]]);
        assert.deepEqual(tableRows()[2], ['New', 'i.mpm.ax/pr/3', elsewhere.imei, 'Model 3', 'Description 3', 'Undo']);
        assert.equal(screen.getByRole('status').textContent, '0 of 2 confirmed present · 1 new');
    });

    it('shows an error when the scanned product does not exist', async () => {
        render(React.createElement(LocationAudit, {locationId: '20'}));
        await scan('i.mpm.ax/pr/99');
        assert.equal(screen.getByRole('alert').textContent, 'No product was found for ID 99.');
        assert.equal(tableRows().length, 2);
    });

    it('summarises the changes, then removes missing products and moves new ones here', async () => {
        render(React.createElement(LocationAudit, {locationId: '20'}));
        await scan('i.mpm.ax/pr/2');
        await scan('i.mpm.ax/pr/3');
        await clickAndFlush('Complete Audit');

        const dialog = within(screen.getByRole('alertdialog'));
        assert.ok(dialog.getByRole('heading', {name: '1 not found → will be removed from this location'}));
        assert.ok(dialog.getByRole('heading', {name: '1 new → will be moved here'}));
        assert.ok(dialog.getByRole('heading', {name: '1 confirmed present → no change'}));
        assert.match(dialog.getByText(/from Shelf C/).textContent, /from Shelf C/);
        assert.equal(mutationCalls.length, 0);

        await clickAndFlush('Remove 1, move 1');
        assert.deepEqual(mutationCalls, [
            {ids: ['1'], data: {location: null}},
            {ids: ['3'], data: {location: {id: '20'}}},
        ]);
        assert.deepEqual(invalidationCalls, [[apolloClient, ['1', '3']]]);
        assert.deepEqual(lockCalls, [['release', '/location/20']]);
        assert.deepEqual(toastCalls, [{
            type: 'success',
            description: 'Audit of Shelf B complete: 1 removed, 1 moved here, 1 confirmed.',
        }]);
    });

    it('warns that everything will be removed when nothing was scanned', async () => {
        render(React.createElement(LocationAudit, {locationId: '20'}));
        await clickAndFlush('Complete Audit');
        assert.match(screen.getByRole('alertdialog').textContent, /every product will be removed/);
        await clickAndFlush('Remove 2');
        assert.deepEqual(mutationCalls, [{ids: ['1', '2'], data: {location: null}}]);
    });

    it('stays on the audit and explains a partial failure', async () => {
        mutationHandler = async () => ({data: {update_product_items: []}});
        render(React.createElement(LocationAudit, {locationId: '20'}));
        await scan('i.mpm.ax/pr/2');
        await clickAndFlush('Complete Audit');
        await clickAndFlush('Remove 1');
        assert.equal(screen.getByRole('alert').textContent,
            '0 of 1 products were confirmed removed from Shelf B. Check your access and try again.');
        assert.deepEqual(lockCalls, []);
        assert.ok(screen.getByRole('alertdialog'));
    });

    it('asks before cancelling, and offers to discard when leaving', async () => {
        render(React.createElement(LocationAudit, {locationId: '20'}));
        await clickAndFlush('Cancel');
        assert.deepEqual(lockCalls, [['requestLeave', '/location/20']]);
        cleanup();

        leavePending = true;
        render(React.createElement(LocationAudit, {locationId: '20'}));
        assert.ok(screen.getByRole('heading', {name: 'Leave audit?'}));
        await clickAndFlush('Discard & leave');
        await clickAndFlush('Stay');
        assert.deepEqual(lockCalls.slice(1), [['leave', '/location/20'], ['stay']]);
    });
});
