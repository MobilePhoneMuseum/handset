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
let printerConnected;
let printCalls;
let printHandler;
let markImeiScans;
let narrow;
let feedbackCalls;
const productLabelTemplate = {name: 'productLabelTemplate'};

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
    if (specifier === '@/lib/printer/quick-print') return require('../../lib/printer/quick-print.ts');
    if (specifier === '@/hooks/use-scan-feedback') return {useScanFeedback: () => (kind) => feedbackCalls.push(kind)};
    if (specifier === '@/components/query-error') {
        return {
            QueryError: ({
                             subject,
                             error
                         }) => React.createElement('div', {role: 'alert'}, `Unable to load ${subject}: ${error.message}`),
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
            AlertDialogMedia: ({children, ...props}) => React.createElement('div', props, children),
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
    if (specifier === '@/components/ui/item') {
        const element = (tag, slot) => {
            const Element = ({children, variant, size, ...props}) => React.createElement(tag, {
                ...props,
                'data-slot': slot,
                'data-variant': variant,
                'data-size': size,
            }, children);
            Element.displayName = slot;
            return Element;
        };
        return {
            ItemGroup: ({children, ...props}) => React.createElement('div', {role: 'list', ...props}, children),
            Item: element('div', 'item'),
            ItemMedia: element('div', 'item-media'),
            ItemContent: element('div', 'item-content'),
            ItemTitle: element('div', 'item-title'),
            ItemDescription: element('p', 'item-description'),
            ItemSeparator: element('hr', 'item-separator'),
            ItemFooter: element('div', 'item-footer'),
        };
    }
    if (specifier === '@/components/data-table-empty') {
        return {
            DataTableEmpty: ({title, description}) => React.createElement('p', null, `${title}. ${description}`),
        };
    }
    if (specifier === '@/components/detail-field') {
        return {
            DetailField: ({label, children}) => React.createElement('div', null,
                React.createElement('dt', null, label), React.createElement('dd', null, children)),
        };
    }
    if (specifier === '@/hooks/use-width-below') {
        return {useWidthBelow: () => ({ref: {current: null}, below: [narrow]})};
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
    if (specifier === '@/components/ui/switch') {
        return {
            Switch: ({checked, onCheckedChange, ...props}) => React.createElement('button', {
                ...props,
                type: 'button',
                role: 'switch',
                'aria-checked': checked,
                onClick: () => onCheckedChange(!checked),
            }),
        };
    }
    if (specifier === '@/hooks/use-printer') {
        return {
            usePrinter: () => ({
                isConnected: printerConnected,
                isPrinting: false,
                printBatchLabels: async (...args) => {
                    printCalls.push(args);
                    return printHandler(...args);
                },
            }),
        };
    }
    if (specifier === '@/lib/printer/label-templates') return {productLabelTemplate};
    if (specifier === '@/hooks/use-local-configuration') return {useAuditMarkImeiScansEnabled: () => markImeiScans};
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
    if (specifier === '@/lib/utils') return {cn: (...classes) => classes.filter(Boolean).join(' ')};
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

async function togglePrint(productId) {
    await act(async () => {
        fireEvent.click(screen.getByRole('switch', {name: `Print label for ${productId}`}));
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
        printerConnected = true;
        printCalls = [];
        printHandler = async (items) => ({success: items.length, failed: 0});
        markImeiScans = false;
        narrow = false;
        feedbackCalls = [];
    });

    afterEach(() => cleanup());

    it('lists every product at the location as not present', () => {
        render(React.createElement(LocationAudit, {locationId: '20'}));
        assert.ok(screen.getByRole('heading', {name: 'Audit: shelf - Shelf B'}));
        assert.deepEqual(tableRows(), [
            ['Not Scanned', 'i.mpm.ax/pr/1', '356938035643809', 'Model 1', 'Description 1', '', 'Undo'],
            ['Not Scanned', 'i.mpm.ax/pr/2', 'SN-ABC123', 'Model 2', 'Description 2', '', 'Undo'],
        ]);
        assert.equal(screen.getByRole('link', {name: 'i.mpm.ax/pr/1'}).getAttribute('target'), '_blank');
        assert.equal(screen.getByRole('status').textContent, '0 of 2 confirmed present · 0 new');
    });

    it('lists products as cards when the list is narrow', async () => {
        narrow = true;
        render(React.createElement(LocationAudit, {locationId: '20'}));
        assert.equal(document.querySelector('table'), null);
        const cards = within(screen.getByRole('list', {name: 'Products'})).getAllByRole('listitem');
        assert.equal(cards.length, 2);
        const first = within(cards[0]);
        assert.ok(first.getByRole('link', {name: 'i.mpm.ax/pr/1'}));
        assert.ok(first.getByRole('img', {name: 'Not Scanned'}));
        assert.ok(first.getByText('Model 1'));
        assert.ok(first.getByText('356938035643809'));
        assert.ok(first.getByText('Description 1'));
        assert.equal(first.getByText('Print label').getAttribute('for'), 'audit-print-1');
        assert.ok(first.getByRole('button', {name: 'Undo scan of 1'}).disabled);

        await scan('i.mpm.ax/pr/1');
        assert.equal(cards[0].getAttribute('data-status'), 'present');
        assert.equal(first.getByRole('button', {name: 'Undo scan of 1'}).disabled, false);
        await togglePrint('1');
        assert.equal(first.getByRole('switch', {name: 'Print label for 1'}).getAttribute('aria-checked'), 'true');
        assert.ok(screen.getByRole('button', {name: 'Print 1 Label'}));
        await clickAndFlush('Undo scan of 1');
        assert.equal(cards[0].getAttribute('data-status'), 'missing');
    });

    it('shows an empty state in the card list when nothing is recorded here', () => {
        narrow = true;
        queryResults.set(productsQuery, {
            loading: false,
            data: {archive_location_by_id: {id: '20', contains_products: []}}
        });
        render(React.createElement(LocationAudit, {locationId: '20'}));
        assert.equal(screen.queryByRole('list', {name: 'Products'}), null);
        assert.ok(screen.getByText('No products recorded here. Scan any that are present to add them.'));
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

    it('keeps the audit while its queries refetch', async () => {
        const {rerender} = render(React.createElement(LocationAudit, {locationId: '20'}));
        await scan('i.mpm.ax/pr/2');
        // Apollo reports loading during a refetch, e.g. after completing the audit invalidates product caches.
        queryResults.set(productsQuery, {...queryResults.get(productsQuery), loading: true});
        rerender(React.createElement(LocationAudit, {locationId: '20'}));
        assert.equal(screen.getByRole('status').textContent, '1 of 2 confirmed present · 0 new');
        assert.ok(screen.getByRole('textbox'));
    });

    it('shows why the location could not be loaded', () => {
        queryResults.set(productsQuery, {loading: false, error: new Error('Network unavailable')});
        render(React.createElement(LocationAudit, {locationId: '20'}));
        assert.equal(screen.getByRole('alert').textContent, 'Unable to load this location: Network unavailable');
    });

    it('gives feedback for each scan: present or new, a duplicate or unknown IMEI, or a failure', async () => {
        render(React.createElement(LocationAudit, {locationId: '20'}));
        await scan('i.mpm.ax/pr/1');
        await scan('i.mpm.ax/pr/3');
        await scan('i.mpm.ax/pr/1');
        assert.deepEqual(feedbackCalls, ['success', 'success', 'warning']);

        await scan('i.mpm.ax/loc/30');
        await scan('i.mpm.ax/pr/99');
        assert.deepEqual(feedbackCalls.slice(-2), ['error', 'error']);

        await scan('UNKNOWN-IMEI');
        assert.equal(feedbackCalls.at(-1), 'warning');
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

    it('shows the print button only while labels are toggled on', async () => {
        render(React.createElement(LocationAudit, {locationId: '20'}));
        assert.equal(screen.queryByRole('button', {name: /^Print \d+ Label/}), null);

        await togglePrint('1');
        assert.ok(screen.getByRole('button', {name: 'Print 1 Label'}));
        await togglePrint('2');
        assert.ok(screen.getByRole('button', {name: 'Print 2 Labels'}));
        await togglePrint('1');
        await togglePrint('2');
        assert.equal(screen.queryByRole('button', {name: /^Print \d+ Label/}), null);
    });

    it('batch prints the toggled labels in table order, then turns every toggle off', async () => {
        render(React.createElement(LocationAudit, {locationId: '20'}));
        await scan('i.mpm.ax/pr/3');
        await togglePrint('3');
        await togglePrint('1');
        await clickAndFlush('Print 2 Labels');

        assert.deepEqual(printCalls, [[[expected[0], elsewhere], productLabelTemplate]]);
        assert.deepEqual(toastCalls.map(({type, description}) => ({type, description})), [
            {type: 'loading', description: 'Printing 2 labels...'},
            {type: 'success', description: 'Printed 2 labels.'},
        ]);
        assert.deepEqual(screen.getAllByRole('switch').map((toggle) => toggle.getAttribute('aria-checked')),
            ['false', 'false', 'false']);
        assert.equal(screen.queryByRole('button', {name: /^Print \d+ Label/}), null);
    });

    it('keeps the toggles when the printer is not connected or nothing printed', async () => {
        printerConnected = false;
        render(React.createElement(LocationAudit, {locationId: '20'}));
        await togglePrint('1');
        await clickAndFlush('Print 1 Label');
        assert.equal(printCalls.length, 0);
        assert.match(toastCalls[0].description, /Printer is not connected/);
        cleanup();

        printerConnected = true;
        printHandler = async (items) => ({success: 0, failed: items.length});
        render(React.createElement(LocationAudit, {locationId: '20'}));
        await togglePrint('1');
        await clickAndFlush('Print 1 Label');
        assert.equal(toastCalls.at(-1).description, 'Batch printing failed. Please check printer connection.');
        assert.equal(screen.getByRole('switch', {name: 'Print label for 1'}).getAttribute('aria-checked'), 'true');
    });

    it('marks IMEI scans for printing when the configuration option is on', async () => {
        markImeiScans = true;
        render(React.createElement(LocationAudit, {locationId: '20'}));
        await scan('sn-abc123');
        await scan(elsewhere.imei);
        await scan('i.mpm.ax/pr/1');
        assert.deepEqual(screen.getAllByRole('switch').map((toggle) => toggle.getAttribute('aria-checked')),
            ['false', 'true', 'true']);
        assert.ok(screen.getByRole('button', {name: 'Print 2 Labels'}));
        // Product links do not mark anything, so only the two IMEI scans notify.
        assert.deepEqual(toastCalls, [
            {type: 'info', description: 'Product 2 marked for label printing.'},
            {type: 'info', description: 'Product 3 marked for label printing.'},
        ]);
    });

    it('notifies when a scanned IMEI is already marked for printing', async () => {
        markImeiScans = true;
        render(React.createElement(LocationAudit, {locationId: '20'}));
        await scan('sn-abc123');
        await scan('sn-abc123');
        assert.deepEqual(toastCalls.slice(1), [
            {type: 'warning', description: 'Product 2 has already been scanned.'},
            {type: 'info', description: 'Product 2 is already marked for label printing.'},
        ]);
    });

    it('does not mark IMEI scans for printing when the configuration option is off', async () => {
        render(React.createElement(LocationAudit, {locationId: '20'}));
        await scan('sn-abc123');
        assert.equal(screen.queryByRole('button', {name: /^Print \d+ Label/}), null);
        assert.deepEqual(toastCalls, []);
    });

    it('drops a toggled product from the batch when it is undone out of the audit', async () => {
        render(React.createElement(LocationAudit, {locationId: '20'}));
        await scan('i.mpm.ax/pr/3');
        await togglePrint('3');
        await clickAndFlush('Undo scan of 3');
        assert.equal(screen.queryByRole('button', {name: /^Print \d+ Label/}), null);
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
        assert.deepEqual(tableRows()[2], ['New', 'i.mpm.ax/pr/3', elsewhere.imei, 'Model 3', 'Description 3', '', 'Undo']);
        assert.equal(screen.getByRole('status').textContent, '0 of 2 confirmed present · 1 new');
    });

    it('keeps scanning while a lookup is pending, then records queued scans in order', async () => {
        let resolveLookup;
        productLookupHandler = async () => new Promise((resolve) => {
            resolveLookup = resolve;
        });
        render(React.createElement(LocationAudit, {locationId: '20'}));
        await scan(elsewhere.imei);
        const input = screen.getByRole('textbox');
        assert.equal(input.disabled, false);
        assert.equal(input.getAttribute('aria-busy'), 'true');
        assert.equal(document.activeElement, input);

        // Scanned before the lookup finishes: queued, not dropped, and the input is ready for another scan.
        await scan('i.mpm.ax/pr/1');
        await scan('sn-abc123');
        assert.equal(input.value, '');
        assert.equal(productLookupCalls.length, 1);
        assert.equal(screen.getByRole('status').textContent, '0 of 2 confirmed present · 0 new');

        await act(async () => {
            resolveLookup(elsewhere);
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        assert.deepEqual(tableRows().map((row) => row[0]), ['Scanned', 'Scanned', 'New']);
        assert.equal(screen.getByRole('status').textContent, '2 of 2 confirmed present · 1 new');
        assert.equal(input.getAttribute('aria-busy'), 'false');
        assert.equal(document.activeElement, input);
    });

    it('holds queued scans until an unknown IMEI has been set aside', async () => {
        let resolveLookup;
        productLookupHandler = async () => new Promise((resolve) => {
            resolveLookup = resolve;
        });
        render(React.createElement(LocationAudit, {locationId: '20'}));
        await scan('000000000000000');
        await scan('i.mpm.ax/pr/1');
        await act(async () => {
            resolveLookup(null);
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        assert.ok(screen.getByRole('alertdialog'));
        assert.equal(screen.getByRole('status').textContent, '0 of 2 confirmed present · 0 new');

        await clickAndFlush('OK, set aside');
        assert.equal(screen.queryByRole('alertdialog'), null);
        assert.equal(screen.getByRole('status').textContent, '1 of 2 confirmed present · 0 new');
    });

    it('shows an error when the scanned product does not exist', async () => {
        render(React.createElement(LocationAudit, {locationId: '20'}));
        await scan('i.mpm.ax/pr/99');
        assert.equal(screen.getByRole('alert').textContent, 'No product was found for ID 99.');
        assert.equal(tableRows().length, 2);
    });

    it('asks for unknown IMEIs to be set aside, then returns to scanning', async () => {
        render(React.createElement(LocationAudit, {locationId: '20'}));
        await scan('000000000000000');

        const dialog = within(screen.getByRole('alertdialog'));
        assert.ok(dialog.getByRole('heading', {name: 'Device not in the archive'}));
        assert.match(dialog.getByText(/Put this device to one side/).textContent,
            /No product has the IMEI\/Serial 000000000000000\. Put this device to one side so it can be reconciled or ingested later/);
        assert.equal(screen.queryByRole('alert'), null);
        assert.equal(tableRows().length, 2);

        await clickAndFlush('OK, set aside');
        assert.equal(screen.queryByRole('alertdialog'), null);
        assert.equal(document.activeElement, screen.getByRole('textbox'));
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

        assert.equal(screen.getByRole('button', {name: 'Remove 1, move 1'}).dataset.variant, 'destructive');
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
