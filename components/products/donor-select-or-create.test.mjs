import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, beforeEach, describe, it} from 'node:test';
import typescript from 'typescript';
import * as productValidation from '../../lib/validations/product.ts';

const require = createRequire(import.meta.url);
const React = require('react');
const {createPortal} = require('react-dom');
const source = await readFile(new URL('./donor-select-or-create.tsx', import.meta.url), 'utf8');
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
const createdDonors = [];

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
                useQuery: () => ({data: undefined, loading: false}),
                useMutation: () => [async (options) => {
                    mutationCalls.push(options);
                    return {data: {create_donor_item: {id: 'donor-1', ...options.variables.data}}};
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
        if (specifier === '@/components/ui/field') {
            return {
                Field: wrapper('div'),
                FieldError: wrapper('div'),
                FieldGroup: wrapper('div'),
                FieldLabel: wrapper('label'),
            };
        }
        if (specifier === '@/components/ui/toast') return {toast: {add: () => undefined}};
        if (specifier === '@/lib/utils') return {cn: (...classes) => classes.filter(Boolean).join(' ')};
        if (specifier === '@/app/products/new/queries') return {CREATE_DONOR: {}, SEARCH_DONORS: {}};
        if (specifier === '@/lib/validations/product') return productValidation;
        if (specifier === '@/lib/apollo/donor-cache') {
            return {
                invalidateDonorCache: async (apolloClient) => {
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

const {CreateDonorDialog, DonorSelectOrCreate} = componentModule.exports;

describe('CreateDonorDialog', {concurrency: false}, () => {
    let outerSubmits;

    beforeEach(() => {
        outerSubmits = 0;
        mutationCalls.length = 0;
        invalidatedClients.length = 0;
        createdDonors.length = 0;
    });

    afterEach(() => {
        cleanup();
    });

    function renderInsideOuterForm() {
        render(React.createElement('form', {
            onSubmit: (event) => {
                event.preventDefault();
                outerSubmits += 1;
            },
        }, React.createElement(CreateDonorDialog, {
            open: true,
            onOpenChange: () => undefined,
            defaultName: 'Jane Doe',
            onCreated: (donor) => createdDonors.push(donor),
        })));
    }

    it('does not submit the surrounding product form', async () => {
        renderInsideOuterForm();

        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Create Donor'}));
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        assert.equal(outerSubmits, 0);
        assert.equal(mutationCalls.length, 1);
        assert.equal(createdDonors[0]?.name, 'Jane Doe');
    });

    it('invalidates cached donor searches after creating a donor', async () => {
        renderInsideOuterForm();

        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Create Donor'}));
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        assert.deepEqual(invalidatedClients, [client]);
    });

    it('does not submit the surrounding form when validation fails', async () => {
        render(React.createElement('form', {
            onSubmit: (event) => {
                event.preventDefault();
                outerSubmits += 1;
            },
        }, React.createElement(CreateDonorDialog, {
            open: true,
            onOpenChange: () => undefined,
            onCreated: () => undefined,
        })));

        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Create Donor'}));
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        assert.equal(outerSubmits, 0);
        assert.equal(mutationCalls.length, 0);
    });
});

describe('DonorSelectOrCreate', () => {
    afterEach(() => {
        cleanup();
    });

    it('labels the donor search input', () => {
        render(React.createElement(DonorSelectOrCreate, {onChange: () => undefined}));
        assert.ok(screen.getByRole('textbox', {name: 'Search donors'}));
    });
});
