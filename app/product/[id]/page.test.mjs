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
let resolveDependency;
// The shared Actions menu is rendered for real, using the same stubs as the page, so its actions stay covered here.
const recordActionsMenuCompiled = typescript.transpileModule(
    await readFile(new URL('../../../components/record-actions-menu.tsx', import.meta.url), 'utf8'),
    {
        compilerOptions: {
            esModuleInterop: true,
            jsx: typescript.JsxEmit.ReactJSX,
            module: typescript.ModuleKind.CommonJS,
            target: typescript.ScriptTarget.ES2020,
        },
    },
).outputText;
let recordActionsMenuModule;

function loadRecordActionsMenu() {
    if (!recordActionsMenuModule) {
        recordActionsMenuModule = {exports: {}};
        new Function('require', 'module', 'exports', recordActionsMenuCompiled)(
            resolveDependency, recordActionsMenuModule, recordActionsMenuModule.exports);
    }
    return recordActionsMenuModule.exports;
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
const PRODUCT_BY_ID = {name: 'product-by-id'};
const productLabelTemplate = {displayName: (item) => item.model_id?.display_name || item.id};
const queryCalls = [];
const printLabelCalls = [];
const toastMessages = [];
let productId = 'product-1';
let productResponse;
let printerConnected = true;
let previewProps;
let summaryProps;

function MockLink({children, href, ...props}) {
    return React.createElement('a', {href, ...props}, children);
}

function MockPageHeadbar({title, children}) {
    return React.createElement('header', null, React.createElement('h1', null, title), children);
}

const passthrough = ({children}) => React.createElement('div', null, children);

const pageModule = {exports: {}};
new Function('require', 'module', 'exports', compiled)(
    resolveDependency = (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === '@/components/record-actions-menu') return loadRecordActionsMenu();
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier === 'next/link') return MockLink;
        if (specifier === 'next/navigation') return {useParams: () => ({id: productId})};
        if (specifier === '@apollo/client/react') {
            return {
                useQuery: (query, options) => {
                    queryCalls.push({query, options});
                    if (query === PRODUCT_BY_ID) return productResponse;
                    throw new Error('Unexpected query');
                },
            };
        }
        if (specifier === '@/app/quick-scan/queries') return {QUICK_SCAN_PRODUCT_BY_ID: PRODUCT_BY_ID};
        if (specifier === '@/components/products/product-summary-card') {
            return {
                getProductTitle: (product) => [product.model_id?.brand_id?.name, product.model_id?.display_name]
                    .filter(Boolean).join(' ') || `Product ${product.id}`,
                ProductSummaryCard: (props) => {
                    summaryProps = props;
                    return React.createElement('section', {'aria-label': 'Product summary'});
                },
            };
        }
        if (specifier === '@/components/page-headbar') return MockPageHeadbar;
        if (specifier === '@hugeicons/react') return {HugeiconsIcon: () => React.createElement('span')};
        if (specifier === '@hugeicons/core-free-icons') return {};
        if (specifier === '@/components/ui/breadcrumb') {
            return {
                Breadcrumb: ({children}) => React.createElement('nav', null, children),
                BreadcrumbList: passthrough,
                BreadcrumbItem: passthrough,
                BreadcrumbLink: ({render, children}) => React.cloneElement(render, null, children),
                BreadcrumbPage: ({children}) => React.createElement('span', null, children),
                BreadcrumbSeparator: () => null,
            };
        }
        if (specifier === '@/components/ui/dropdown-menu') {
            return {
                DropdownMenu: passthrough,
                DropdownMenuContent: passthrough,
                DropdownMenuGroup: passthrough,
                DropdownMenuItem: ({children, ...props}) => React.createElement('button', props, children),
                DropdownMenuLabel: passthrough,
                DropdownMenuTrigger: ({render}) => render,
            };
        }
        if (specifier === '@/components/ui/button') {
            return {Button: ({children, ...props}) => React.createElement('button', props, children)};
        }
        if (specifier === '@/components/products/change-product-location-dialog') {
            return {
                ChangeProductLocationDialog: (props) => props.open
                    ? React.createElement('section', {
                        role: 'dialog',
                        'aria-label': 'Change Location Dialog',
                        'data-product-id': props.productId,
                        'data-location-id': props.currentLocation?.id ?? '',
                    })
                    : null,
            };
        }
        if (specifier === '@/lib/location-slug') return {product_slug: '/pr/'};
        if (specifier === '@/hooks/use-printer') {
            return {
                usePrinter: () => ({
                    isConnected: printerConnected,
                    printLabel: async (...args) => {
                        printLabelCalls.push(args);
                        return true;
                    },
                }),
            };
        }
        if (specifier === '@/components/ui/toast') return {toast: {add: (message) => toastMessages.push(message)}};
        if (specifier === '@/lib/printer/label-templates') return {productLabelTemplate};
        if (specifier === '@/components/printer/label-preview-dialog') {
            return {
                LabelPreviewDialog: (props) => {
                    previewProps = props;
                    return props.open
                        ? React.createElement('section', {role: 'dialog', 'aria-label': 'Product Label Preview'})
                        : null;
                },
            };
        }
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
                ProductAssetsSection: ({productId: linkedProductId}) => React.createElement('section', {
                    'aria-label': 'Linked assets',
                    'data-product-id': linkedProductId,
                }),
            };
        }
        throw new Error(`Unexpected product page dependency: ${specifier}`);
    },
    pageModule,
    pageModule.exports,
);

const {default: ProductPage} = pageModule.exports;

function setLoadedResponse() {
    productResponse = {
        data: {
            product_by_id: {
                id: productId,
                status: 'published',
                imei: '356938035643809',
                description: null,
                location: {id: 'location-1', name: 'Storage Room', slug: null, type: null},
                model_id: {id: 'model-1', name: '3310', display_name: '3310', brand_id: {id: 'brand-1', name: 'Nokia'}},
            },
        },
        loading: false,
        error: null,
    };
}

afterEach(() => {
    cleanup();
    documentTitles.length = 0;
    queryCalls.length = 0;
    printLabelCalls.length = 0;
    toastMessages.length = 0;
    printerConnected = true;
    previewProps = undefined;
    summaryProps = undefined;
    productId = 'product-1';
    setLoadedResponse();
});

setLoadedResponse();

describe('Product detail page', () => {
    it('queries the product by route id and renders the shared summary card', () => {
        render(React.createElement(ProductPage));

        assert.deepEqual(queryCalls.at(-1).options.variables, {id: 'product-1'});
        assert.ok(screen.getByRole('region', {name: 'Product summary'}));
        assert.strictEqual(summaryProps.product, productResponse.data.product_by_id);
        assert.equal(screen.getByRole('heading', {level: 1}).textContent, 'Product - Nokia 3310');
        assert.equal(screen.getByRole('link', {name: 'Products'}).getAttribute('href'), '/products');
    });

    it('lists the assets linked to the loaded product', () => {
        const view = render(React.createElement(ProductPage));
        assert.equal(screen.getByRole('region', {name: 'Linked assets'}).getAttribute('data-product-id'), 'product-1');

        productResponse = {data: undefined, loading: true, error: null};
        view.rerender(React.createElement(ProductPage));
        assert.equal(screen.queryByRole('region', {name: 'Linked assets'}), null);
    });

    it('titles the page after the product once it loads', () => {
        const loaded = productResponse;
        productResponse = {data: undefined, loading: true, error: null};
        const view = render(React.createElement(ProductPage));
        assert.equal(screen.getByRole('heading', {level: 1}).textContent, 'Product');
        assert.deepEqual(documentTitles, [undefined]);

        productResponse = loaded;
        view.rerender(React.createElement(ProductPage));
        assert.equal(documentTitles.at(-1), 'Nokia 3310');
    });

    it('does not show Actions until a product is loaded', () => {
        productResponse = {data: undefined, loading: true, error: null};
        const view = render(React.createElement(ProductPage));
        assert.equal(screen.queryByRole('button', {name: 'Actions...'}), null);
        assert.ok(screen.getByRole('status', {name: 'Loading product'}));

        productResponse = {data: {product_by_id: null}, loading: false, error: null};
        view.rerender(React.createElement(ProductPage));
        assert.equal(screen.queryByRole('button', {name: 'Actions...'}), null);
        assert.match(screen.getByRole('alert').textContent, /missing or you do not have permission/);
    });

    it('reports query errors', () => {
        productResponse = {data: undefined, loading: false, error: new Error('Network unavailable')};

        render(React.createElement(ProductPage));

        assert.match(screen.getByRole('alert').textContent, /Unable to load this product: Network unavailable/);
        assert.equal(screen.queryByRole('region', {name: 'Product summary'}), null);
    });

    it('opens the change location dialog from the Actions menu', () => {
        render(React.createElement(ProductPage));

        fireEvent.click(screen.getByRole('button', {name: 'Location'}));

        const dialog = screen.getByRole('dialog', {name: 'Change Location Dialog'});
        assert.equal(dialog.getAttribute('data-product-id'), 'product-1');
        assert.equal(dialog.getAttribute('data-location-id'), 'location-1');
    });

    it('closes dialogs when navigating to another product', () => {
        const view = render(React.createElement(ProductPage));
        fireEvent.click(screen.getByRole('button', {name: 'Location'}));
        fireEvent.click(screen.getByRole('button', {name: 'Preview & Print...'}));
        assert.ok(screen.getByRole('dialog', {name: 'Change Location Dialog'}));
        assert.ok(screen.getByRole('dialog', {name: 'Product Label Preview'}));

        productId = 'product-2';
        setLoadedResponse();
        view.rerender(React.createElement(ProductPage));

        assert.equal(screen.queryByRole('dialog', {name: 'Change Location Dialog'}), null);
        assert.equal(screen.queryByRole('dialog', {name: 'Product Label Preview'}), null);
    });

    it('prints two small product labels from the Quick Tag action', async () => {
        const product = productResponse.data.product_by_id;
        render(React.createElement(ProductPage));

        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Quick Tag (print 2 labels)'}));
            await Promise.resolve();
        });

        assert.deepEqual(printLabelCalls, [[product, productLabelTemplate, {copies: 2}]]);
    });

    it('opens the label preview with the loaded product and template', () => {
        const product = productResponse.data.product_by_id;
        render(React.createElement(ProductPage));

        fireEvent.click(screen.getByRole('button', {name: 'Preview & Print...'}));

        assert.strictEqual(previewProps.item, product);
        assert.strictEqual(previewProps.template, productLabelTemplate);
        assert.equal(previewProps.open, true);
    });
});
