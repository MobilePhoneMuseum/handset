import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, beforeEach, describe, it} from 'node:test';
import typescript from 'typescript';
import {createFakeEntityCombobox} from '../entity-combobox-test-support.mjs';
import * as productValidation from '../../lib/validations/product.ts';

const require = createRequire(import.meta.url);
const React = require('react');
const {createPortal} = require('react-dom');
const source = await readFile(new URL('./model-select-or-create.tsx', import.meta.url), 'utf8');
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
const client = {};
const mutationCalls = [];
const invalidatedClients = [];
const queryCalls = [];
const SEARCH_MODELS = {name: 'models'};
const SEARCH_BRANDS = {name: 'brands'};
let modelResults = [];
let brandResults = [];

function wrapper(tag) {
    function MockWrapper({children, ...props}) {
        return React.createElement(tag, props, children);
    }

    MockWrapper.displayName = `Mock${tag}`;
    return MockWrapper;
}

const MockInput = React.forwardRef(function MockInput(props, ref) {
    return React.createElement('input', {...props, ref});
});
const MockTextarea = React.forwardRef(function MockTextarea(props, ref) {
    return React.createElement('textarea', {...props, ref});
});

const componentModule = {exports: {}};
new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier === '@apollo/client/react') {
            return {
                useApolloClient: () => client,
                useQuery: (query, options) => {
                    queryCalls.push({query, options});
                    if (options.skip) return {data: undefined, loading: false};
                    if (query === SEARCH_MODELS) return {data: {model: modelResults}, loading: false};
                    if (query === SEARCH_BRANDS) return {data: {brand: brandResults}, loading: false};
                    return {data: undefined, loading: false};
                },
                useMutation: () => [async (options) => {
                    mutationCalls.push(options);
                    return {data: {create_model_item: {id: 'model-1', ...options.variables.data}}};
                }, {loading: false}],
            };
        }
        if (specifier === 'react-hook-form') return require('react-hook-form');
        if (specifier === '@hookform/resolvers/zod') return require('@hookform/resolvers/zod');
        if (specifier === '@hugeicons/react') return {HugeiconsIcon: () => null};
        if (specifier === '@hugeicons/core-free-icons') return new Proxy({}, {get: () => ({})});
        if (specifier === '@/components/ui/button') {
            return {Button: ({children, ...props}) => React.createElement('button', props, children)};
        }
        if (specifier === '@/components/ui/input') return {Input: MockInput};
        if (specifier === '@/components/ui/textarea') return {Textarea: MockTextarea};
        if (specifier === '@/components/ui/dialog') {
            return {
                // Mirror the real dialog: rendered through a portal, outside the outer form in the DOM.
                Dialog: ({open, children}) => open ? createPortal(children, document.body) : null,
                DialogClose: ({children}) => React.createElement('button', {type: 'button'}, children),
                DialogContent: ({children}) => React.createElement('section', {role: 'dialog'}, children),
                DialogDescription: wrapper('p'),
                DialogFooter: wrapper('footer'),
                DialogHeader: wrapper('header'),
                DialogTitle: wrapper('h2'),
            };
        }
        if (specifier === '@/components/ui/badge') return {Badge: wrapper('span')};
        if (specifier === '@/components/ui/select') {
            return {
                Select: ({children}) => React.createElement(React.Fragment, null, children),
                SelectContent: () => null,
                SelectGroup: wrapper('div'),
                SelectItem: () => null,
                SelectTrigger: ({children, id}) => React.createElement('button', {type: 'button', id}, children),
                SelectValue: () => null,
            };
        }
        if (specifier === '@/components/ui/field') {
            return {
                Field: wrapper('div'),
                FieldDescription: wrapper('p'),
                FieldError: wrapper('div'),
                FieldGroup: wrapper('div'),
                FieldLabel: wrapper('label'),
                FieldLegend: wrapper('legend'),
                FieldSet: wrapper('fieldset'),
            };
        }
        if (specifier === '@/components/entity-combobox') return {EntityCombobox: createFakeEntityCombobox(React)};
        if (specifier === '@/components/ui/toast') return {toast: {add: () => undefined}};
        if (specifier === '@/lib/utils') return {cn: (...classes) => classes.filter(Boolean).join(' ')};
        if (specifier === '@/app/products/new/queries') {
            return {CREATE_MODEL: {}, SEARCH_BRANDS, SEARCH_FORM_FACTORS: {}, SEARCH_MODELS};
        }
        if (specifier === '@/lib/validations/product') return productValidation;
        if (specifier === '@/lib/apollo/model-cache') {
            return {
                invalidateModelCache: async (apolloClient) => {
                    invalidatedClients.push(apolloClient);
                },
            };
        }
        if (specifier === '@/types/gql/schema') return {};
        throw new Error(`Unexpected dependency: ${specifier}`);
    },
    componentModule,
    componentModule.exports,
);

const {CreateModelDialog, ModelSelectOrCreate} = componentModule.exports;

describe('CreateModelDialog', {concurrency: false}, () => {
    let outerSubmits;

    beforeEach(() => {
        outerSubmits = 0;
        mutationCalls.length = 0;
        invalidatedClients.length = 0;
    });

    afterEach(() => {
        cleanup();
    });

    it('does not submit the surrounding product form', async () => {
        render(React.createElement('form', {
            onSubmit: (event) => {
                event.preventDefault();
                outerSubmits += 1;
            },
        }, React.createElement(CreateModelDialog, {
            open: true,
            onOpenChange: () => undefined,
            defaultName: 'Fairphone 4',
            onCreated: () => undefined,
        })));

        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Create Model'}));
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        assert.equal(outerSubmits, 0);
    });
});

describe('ModelSelectOrCreate', {concurrency: false}, () => {
    const nokia = {
        id: 'model-9', name: '3310', display_name: '3310', slug: 'nokia-3310', codename: null, release_year: 2000,
        brand_id: {id: 'brand-1', name: 'Nokia'}, form_factor_id: {id: '14', name: 'Bar'},
    };
    let changes;

    function renderPicker(props = {}) {
        render(React.createElement(ModelSelectOrCreate, {
            selectedModel: null,
            onChange: (model) => changes.push(model),
            ...props,
        }));
    }

    beforeEach(() => {
        changes = [];
        modelResults = [nokia];
        brandResults = [{id: 'brand-1', name: 'Nokia'}];
        queryCalls.length = 0;
        mutationCalls.length = 0;
    });

    afterEach(() => {
        cleanup();
    });

    it('labels the model search input', () => {
        renderPicker();
        assert.ok(screen.getByRole('textbox', {name: 'Search models'}));
    });

    it('searches models that are not deleted, only once opened', () => {
        renderPicker();
        assert.equal(queryCalls.at(-1).options.skip, true);

        fireEvent.focus(screen.getByRole('textbox', {name: 'Search models'}));
        assert.equal(queryCalls.at(-1).query, SEARCH_MODELS);
        assert.deepEqual(queryCalls.at(-1).options.variables, {
            search: undefined,
            limit: 20,
            filter: {status: {_neq: 'deleted'}},
        });
    });

    it('lists models with their brand and selects one', () => {
        renderPicker();
        fireEvent.focus(screen.getByRole('textbox', {name: 'Search models'}));
        fireEvent.click(screen.getByRole('button', {name: /Nokia 3310/}));

        assert.deepEqual(changes, [nokia]);
    });

    it('shows the selected model and clears it with Change', () => {
        renderPicker({selectedModel: nokia});
        assert.match(document.body.textContent, /Nokia\s*3310/);
        assert.match(document.body.textContent, /Bar/);

        fireEvent.click(screen.getByRole('button', {name: 'Change'}));
        assert.deepEqual(changes, [null]);
    });

    it('opens the create dialog with the typed name, where a brand can be searched and picked', () => {
        renderPicker();
        fireEvent.change(screen.getByRole('textbox', {name: 'Search models'}), {target: {value: 'Fairphone 4'}});
        fireEvent.click(screen.getByRole('button', {name: 'New Model'}));

        assert.ok(screen.getByRole('heading', {name: 'Create New Model'}));
        assert.equal(screen.getByPlaceholderText('e.g. Fairphone 4').value, 'Fairphone 4');

        fireEvent.focus(screen.getByRole('textbox', {name: 'Search brands'}));
        assert.equal(queryCalls.findLast((call) => call.query === SEARCH_BRANDS).options.variables.limit, 50);
        fireEvent.click(screen.getByRole('button', {name: 'Nokia'}));

        assert.equal(screen.queryByRole('textbox', {name: 'Search brands'}), null);
        assert.ok(screen.getByText('Nokia'));
    });
});
