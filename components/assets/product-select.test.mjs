import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, beforeEach, describe, it} from 'node:test';
import typescript from 'typescript';
import {createFakeEntityCombobox} from '../entity-combobox-test-support.mjs';

const require = createRequire(import.meta.url);
const React = require('react');
const transpile = async (path) => typescript.transpileModule(await readFile(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: {
        esModuleInterop: true,
        jsx: typescript.JsxEmit.ReactJSX,
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020,
    },
}).outputText;
const compiled = await transpile('./product-select.tsx');
const dom = new JSDOM('<!doctype html><html><body></body></html>', {url: 'http://localhost'});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.Node = dom.window.Node;
globalThis.MutationObserver = dom.window.MutationObserver;
Object.defineProperty(globalThis, 'navigator', {value: dom.window.navigator, configurable: true});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const {act, cleanup, fireEvent, render, screen} = await import('@testing-library/react');
const SEARCH_PRODUCTS_FOR_ASSET = {name: 'search-products'};
const queryCalls = [];
const changes = [];
let response;

const nokia = {
    id: '12',
    imei: '356938035643809',
    model_id: {name: '3310', display_name: '3310', brand_id: {name: 'Nokia'}}
};
const unnamed = {id: '13', imei: null, model_id: null};

const MockInput = React.forwardRef(function MockInput(props, ref) {
    return React.createElement('input', {...props, ref});
});

const componentModule = {exports: {}};
const mockRequire = (specifier) => {
    if (specifier === 'react') return React;
    if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
    if (specifier === '@apollo/client/react') {
        return {
            useQuery: (query, options) => {
                queryCalls.push({query, options});
                return options.skip ? {data: undefined, loading: false} : response;
            },
        };
    }
    if (specifier === '@hugeicons/react') return {HugeiconsIcon: () => null};
    if (specifier === '@hugeicons/core-free-icons') return new Proxy({}, {get: () => ({})});
    if (specifier === '@/components/ui/button') {
        return {Button: ({children, ...props}) => React.createElement('button', props, children)};
    }
    if (specifier === '@/components/ui/input') return {Input: MockInput};
    if (specifier === '@/components/ui/field') {
        return {FieldError: ({children}) => React.createElement('div', {role: 'alert'}, children)};
    }
    if (specifier === '@/lib/utils') return {cn: (...classes) => classes.filter(Boolean).join(' ')};
    if (specifier === '@/lib/location-slug') return {product_slug: 'i.mpm.ax/pr/', shortUrlHost: 'i.mpm.ax'};
    if (specifier === '@/app/products/product-filter') {
        return {buildProductFilter: (search, status, host) => ({search, status, host})};
    }
    if (specifier === '@/app/assets/queries') return {SEARCH_PRODUCTS_FOR_ASSET};
    if (specifier === '@/components/entity-combobox') return {EntityCombobox: createFakeEntityCombobox(React)};
    if (specifier === '@/components/products/product-summary-card') {
        return {
            getProductTitle: (product) => [product.model_id?.brand_id?.name, product.model_id?.display_name]
                .filter(Boolean).join(' ') || `Product ${product.id}`,
        };
    }
    throw new Error(`Unexpected product select dependency: ${specifier}`);
};
new Function('require', 'module', 'exports', compiled)(mockRequire, componentModule, componentModule.exports);
const {ProductSelect} = componentModule.exports;

function Harness({initialProduct = null, disabled, error}) {
    const [selectedProduct, setSelectedProduct] = React.useState(initialProduct);
    return React.createElement(ProductSelect, {
        selectedProduct,
        disabled,
        error,
        onChange: (product) => {
            changes.push(product);
            setSelectedProduct(product);
        },
    });
}

beforeEach(() => {
    response = {data: {product: [nokia, unnamed]}, loading: false};
});

afterEach(() => {
    cleanup();
    queryCalls.length = 0;
    changes.length = 0;
});

describe('ProductSelect', {concurrency: false}, () => {
    it('does not search until the input is focused', () => {
        render(React.createElement(Harness));

        assert.equal(queryCalls.at(-1).options.skip, true);
        assert.equal(screen.queryByRole('button', {name: /Nokia 3310/}), null);
    });

    it('lists matching products, searching with the Products list filter', async () => {
        render(React.createElement(Harness));

        fireEvent.focus(screen.getByRole('textbox', {name: 'Search products'}));

        assert.equal(queryCalls.at(-1).query, SEARCH_PRODUCTS_FOR_ASSET);
        assert.deepEqual(queryCalls.at(-1).options.variables, {
            filter: {search: '', status: 'all', host: 'i.mpm.ax'},
            limit: 20,
        });
        assert.ok(screen.getByRole('button', {name: /Nokia 3310\s*#12 · 356938035643809/}));
        assert.ok(screen.getByRole('button', {name: /Product 13\s*#13/}));

        fireEvent.change(screen.getByRole('textbox', {name: 'Search products'}), {target: {value: 'nokia'}});
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 350));
        });
        assert.deepEqual(queryCalls.at(-1).options.variables.filter, {
            search: 'nokia',
            status: 'all',
            host: 'i.mpm.ax'
        });
    });

    it('selects a product and shows it with its URI, then clears it with Change', () => {
        render(React.createElement(Harness));
        fireEvent.focus(screen.getByRole('textbox', {name: 'Search products'}));

        fireEvent.click(screen.getByRole('button', {name: /Nokia 3310/}));

        assert.deepEqual(changes, [nokia]);
        assert.equal(screen.queryByRole('textbox', {name: 'Search products'}), null);
        assert.match(document.body.textContent, /i\.mpm\.ax\/pr\/12 · 356938035643809/);

        fireEvent.click(screen.getByRole('button', {name: 'Change'}));

        assert.deepEqual(changes, [nokia, null]);
        assert.ok(screen.getByRole('textbox', {name: 'Search products'}));
    });

    it('shows loading and empty states', () => {
        response = {data: undefined, loading: true};
        const view = render(React.createElement(Harness));
        fireEvent.focus(screen.getByRole('textbox', {name: 'Search products'}));
        assert.match(document.body.textContent, /Searching products/);

        response = {data: {product: []}, loading: false};
        view.rerender(React.createElement(Harness));
        assert.match(document.body.textContent, /No products found\./);
    });

    it('hides Change when disabled and shows an error', () => {
        render(React.createElement(Harness, {initialProduct: nokia, disabled: true, error: 'Pick a product'}));

        assert.equal(screen.queryByRole('button', {name: 'Change'}), null);
        assert.equal(screen.getByRole('alert').textContent, 'Pick a product');
    });
});
