import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, beforeEach, describe, it} from 'node:test';
import typescript from 'typescript';
import * as productValidation from '../../lib/validations/product.ts';

const require = createRequire(import.meta.url);
const React = require('react');
const source = await readFile(new URL('./product-create-form.tsx', import.meta.url), 'utf8');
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
globalThis.MutationObserver = dom.window.MutationObserver;
Object.defineProperty(globalThis, 'navigator', {value: dom.window.navigator, configurable: true});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const {act, cleanup, fireEvent, render, screen} = await import('@testing-library/react');
const createMutation = {};
const routerPushes = [];
const mutationCalls = [];
const printCalls = [];
const toastCalls = [];
const autoprintSubscribers = new Set();
let mutationHandler;
let printHandler;
let printerConnected;
let printerPrinting;
const product = {
    id: 'product-1',
    imei: null,
    model_id: {id: 'model-1', name: 'Test Model', display_name: 'Test Model', brand_id: {name: 'Test Brand'}},
};
const client = {query: async () => ({data: {product: []}})};
const componentModule = {exports: {}};

function wrapper(tag) {
    function MockWrapper({children, ...props}) {
        return React.createElement(tag, props, children);
    }

    MockWrapper.displayName = `Mock${tag}`;
    return MockWrapper;
}

function setMockLabelAutoprint(value) {
    dom.window.localStorage.setItem('LABEL_AUTOPRINT', JSON.stringify(value));
    for (const subscriber of autoprintSubscribers) subscriber();
}

const MockInput = React.forwardRef(function MockInput(props, ref) {
    return React.createElement('input', {...props, ref});
});

new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier === '@/components/unsaved-changes-guard') {
            return {
                UnsavedChangesGuard: ({active}) => React.createElement('output', {
                    'data-testid': 'unsaved-guard',
                    'data-active': String(active)
                })
            };
        }
        if (specifier === '@/lib/printer/quick-print') return require('../../lib/printer/quick-print.ts');
        if (specifier === 'next/navigation') return {useRouter: () => ({push: (path) => routerPushes.push(path)})};
        if (specifier === '@/lib/auth/access-token') return {getAccessToken: async () => 'token'};
        if (specifier === '@apollo/client/react') {
            return {
                useApolloClient: () => client,
                useMutation: () => [async (options) => {
                    mutationCalls.push(options);
                    return mutationHandler(options);
                }, {loading: false}],
            };
        }
        if (specifier === 'react-hook-form') return require('react-hook-form');
        if (specifier === '@hookform/resolvers/zod') return require('@hookform/resolvers/zod');
        if (specifier === '@hugeicons/react') return {HugeiconsIcon: () => React.createElement('span')};
        if (specifier === '@hugeicons/core-free-icons') return new Proxy({}, {get: () => ({})});
        if (specifier === '@/components/ui/button') {
            return {Button: ({children, ...props}) => React.createElement('button', props, children)};
        }
        if (specifier === '@/components/ui/input') {
            return {Input: MockInput};
        }
        if (specifier === '@/components/ui/textarea') return {Textarea: (props) => React.createElement('textarea', props)};
        if (specifier === '@/components/ui/card') {
            return {
                Card: wrapper('div'),
                CardContent: wrapper('div'),
                CardDescription: wrapper('p'),
                CardHeader: wrapper('header'),
                CardTitle: wrapper('h2'),
            };
        }
        if (specifier === '@/components/ui/dialog') {
            return {
                Dialog: ({open, onOpenChange, children}) => open ? React.createElement(React.Fragment, null,
                    children,
                    React.createElement('button', {
                        type: 'button',
                        onClick: () => onOpenChange(false)
                    }, 'Dismiss dialog'),
                ) : null,
                DialogContent: ({children}) => React.createElement('section', {role: 'dialog'}, children),
                DialogDescription: wrapper('p'),
                DialogFooter: wrapper('footer'),
                DialogHeader: wrapper('header'),
                DialogTitle: wrapper('h2'),
            };
        }
        if (specifier === '@/components/ui/select') {
            return {
                Select: ({children}) => React.createElement(React.Fragment, null, children),
                SelectContent: wrapper('div'),
                SelectItem: ({children, value}) => React.createElement('button', {type: 'button', value}, children),
                SelectTrigger: ({
                                    children,
                                    ...props
                                }) => React.createElement('button', {type: 'button', ...props}, children),
                SelectValue: ({placeholder}) => React.createElement('span', null, placeholder),
            };
        }
        if (specifier === '@/components/ui/field') {
            return {
                Field: wrapper('div'),
                FieldDescription: wrapper('p'),
                FieldError: wrapper('div'),
                FieldGroup: wrapper('div'),
                FieldLabel: wrapper('label'),
            };
        }
        if (specifier === '@/components/ui/toast') return {toast: {add: (toast) => toastCalls.push(toast)}};
        if (specifier === '@/hooks/use-printer') {
            return {
                usePrinter: () => ({
                    isConnected: printerConnected, isPrinting: printerPrinting, printLabel: (...args) => {
                        printCalls.push(args);
                        return printHandler(...args);
                    }
                })
            };
        }
        if (specifier === '@/hooks/use-local-configuration') {
            return {
                getLabelAutoprint: () => dom.window.localStorage.getItem('LABEL_AUTOPRINT') === 'true',
                useLabelAutoprintEnabled: () => React.useSyncExternalStore(
                    (subscriber) => {
                        autoprintSubscribers.add(subscriber);
                        return () => autoprintSubscribers.delete(subscriber);
                    },
                    () => dom.window.localStorage.getItem('LABEL_AUTOPRINT') === 'true',
                    () => false,
                ),
            };
        }
        if (specifier === '@/app/products/new/queries') return {
            CREATE_PRODUCT: createMutation,
            LOOKUP_PRODUCT_BY_IMEI: {}
        };
        if (specifier === '@/lib/validations/product') return productValidation;
        if (specifier === '@/components/products/model-select-or-create') {
            return {
                ModelSelectOrCreate: ({onChange}) => React.createElement('button', {
                    type: 'button',
                    onClick: () => onChange('model-1', {id: 'model-1', slug: 'test-model', name: 'Test Model'}),
                }, 'Select Test Model'),
            };
        }
        if (specifier === '@/components/products/donor-select-or-create') {
            return {DonorSelectOrCreate: () => null};
        }
        if (specifier === '@/components/products/product-image-capture') {
            return {
                ProductImageCapture: ({onUploadingChange}) => React.createElement(React.Fragment, null,
                    React.createElement('button', {
                        type: 'button',
                        onClick: () => onUploadingChange(true)
                    }, 'Start upload'),
                    React.createElement('button', {
                        type: 'button',
                        onClick: () => onUploadingChange(false)
                    }, 'Finish upload'),
                ),
            };
        }
        if (specifier === '@/components/products/change-product-location-dialog') {
            return {ChangeProductLocationDialog: () => null};
        }
        if (specifier === '../ui/button-group') return {ButtonGroup: wrapper('div'), ButtonGroupText: wrapper('span')};
        if (specifier === '@/components/ui/label') return {Label: wrapper('label')};
        if (specifier === '@/components/ui/alert') {
            return {
                Alert: ({children, ...props}) => React.createElement('div', {role: 'alert', ...props}, children),
                AlertDescription: wrapper('p'),
                AlertTitle: wrapper('h2'),
            };
        }
        if (specifier === '@/lib/printer/label-templates') return {productLabelTemplate: {id: 'product-label-template'}};
        if (specifier === '@/lib/apollo/product-cache') return {
            invalidateProductCache: async () => {
            }
        };
        if (specifier === '@/components/ui/tooltip') {
            return {Tooltip: wrapper('div'), TooltipContent: wrapper('div'), TooltipTrigger: wrapper('div')};
        }
        throw new Error(`Unexpected dependency: ${specifier}`);
    },
    componentModule,
    componentModule.exports,
);

const {ProductCreateForm} = componentModule.exports;

describe('ProductCreateForm automatic label printing', {concurrency: false}, () => {
    beforeEach(() => {
        dom.window.localStorage.clear();
        routerPushes.length = 0;
        mutationCalls.length = 0;
        printCalls.length = 0;
        toastCalls.length = 0;
        printerConnected = true;
        printerPrinting = false;
        printHandler = async () => true;
        mutationHandler = async () => ({data: {create_product_item: product}});
    });

    afterEach(() => {
        cleanup();
        autoprintSubscribers.clear();
        dom.window.localStorage.clear();
    });

    async function createProduct() {
        render(React.createElement(ProductCreateForm));
        fireEvent.click(screen.getByRole('button', {name: 'Skip'}));
        fireEvent.click(screen.getByRole('button', {name: 'Select Test Model'}));
        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Register Product'}));
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
    }

    it('automatically prints two labels using the created product when enabled', async () => {
        render(React.createElement(ProductCreateForm));
        fireEvent.click(screen.getByRole('button', {name: 'Skip'}));
        fireEvent.click(screen.getByRole('button', {name: 'Select Test Model'}));
        dom.window.localStorage.setItem('LABEL_AUTOPRINT', 'true');
        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Register Product'}));
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        assert.deepEqual(printCalls, [[product, {id: 'product-label-template'}, {copies: 2}]]);
        assert.ok(screen.getByRole('heading', {name: 'Product #product-1 Registered'}));
    });

    it('shows the autoprint alert before the submit button only while enabled', () => {
        render(React.createElement(ProductCreateForm));
        assert.equal(screen.queryByRole('alert'), null);

        act(() => setMockLabelAutoprint(true));
        const alert = screen.getByRole('alert');
        const submitButton = screen.getByRole('button', {name: 'Register Product'});
        assert.match(alert.textContent, /Label Autoprint is on/);
        assert.ok(submitButton.compareDocumentPosition(alert) & dom.window.Node.DOCUMENT_POSITION_PRECEDING);

        act(() => setMockLabelAutoprint(false));
        assert.equal(screen.queryByRole('alert'), null);
    });

    it('does not automatically print when disabled or product creation fails', async () => {
        await createProduct();
        assert.deepEqual(printCalls, []);
        cleanup();

        dom.window.localStorage.setItem('LABEL_AUTOPRINT', 'true');
        mutationHandler = async () => {
            throw new Error('Creation failed');
        };
        await createProduct();
        assert.deepEqual(printCalls, []);
        assert.deepEqual(toastCalls.at(-1), {type: 'error', description: 'Creation failed'});
        assert.equal(screen.queryByRole('heading', {name: 'Product #product-1 Registered'}), null);
    });

    it('does not start an automatic print while the printer is busy', async () => {
        dom.window.localStorage.setItem('LABEL_AUTOPRINT', 'true');
        printerPrinting = true;
        await createProduct();

        assert.deepEqual(printCalls, []);
        assert.ok(screen.getByRole('heading', {name: 'Product #product-1 Registered'}));
        assert.deepEqual(toastCalls.at(-1), {
            type: 'error',
            description: 'Printer is busy. Please wait for the current print job to finish.',
        });
    });

    it('keeps product creation successful if automatic printing is unavailable or fails', async () => {
        dom.window.localStorage.setItem('LABEL_AUTOPRINT', 'true');
        printerConnected = false;
        await createProduct();
        assert.ok(screen.getByRole('heading', {name: 'Product #product-1 Registered'}));
        assert.equal(printCalls.length, 0);
        assert.equal(toastCalls.at(-1).type, 'error');
        cleanup();

        printerConnected = true;
        printHandler = async () => false;
        await createProduct();
        assert.ok(screen.getByRole('heading', {name: 'Product #product-1 Registered'}));
        assert.equal(printCalls.length, 1);
        assert.deepEqual(toastCalls.at(-1), {type: 'error', description: 'Label print failed.'});
    });
});

describe('ProductCreateForm submission guards', {concurrency: false}, () => {
    beforeEach(() => {
        dom.window.localStorage.clear();
        mutationCalls.length = 0;
        printCalls.length = 0;
        toastCalls.length = 0;
        printerConnected = true;
        printerPrinting = false;
        printHandler = async () => true;
        mutationHandler = async () => ({data: {create_product_item: product}});
    });

    afterEach(() => {
        cleanup();
        dom.window.localStorage.clear();
    });

    it('resets the form when the success dialog is dismissed', async () => {
        render(React.createElement(ProductCreateForm));
        fireEvent.click(screen.getByRole('button', {name: 'Skip'}));
        fireEvent.click(screen.getByRole('button', {name: 'Select Test Model'}));
        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Register Product'}));
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        assert.ok(screen.getByRole('heading', {name: 'Product #product-1 Registered'}));

        fireEvent.click(screen.getByRole('button', {name: 'Dismiss dialog'}));

        assert.equal(screen.queryByRole('heading', {name: 'Product #product-1 Registered'}), null);
        assert.ok(screen.getByRole('button', {name: 'Skip'}));
        assert.equal(screen.getByRole('button', {name: 'Register Product'}).disabled, true);
        assert.equal(mutationCalls.length, 1);
    });

    it('blocks registration while the reference photo is uploading', async () => {
        render(React.createElement(ProductCreateForm));
        fireEvent.click(screen.getByRole('button', {name: 'Skip'}));
        fireEvent.click(screen.getByRole('button', {name: 'Select Test Model'}));
        fireEvent.click(screen.getByRole('button', {name: 'Start upload'}));

        const uploadingButton = screen.getByRole('button', {name: 'Uploading Photo...'});
        assert.equal(uploadingButton.disabled, true);
        await act(async () => {
            fireEvent.submit(uploadingButton.closest('form'));
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        assert.equal(mutationCalls.length, 0);

        fireEvent.click(screen.getByRole('button', {name: 'Finish upload'}));
        assert.equal(screen.getByRole('button', {name: 'Register Product'}).disabled, false);
    });

    it('associates labels with the status, description and note controls', () => {
        render(React.createElement(ProductCreateForm));
        assert.equal(screen.getByLabelText('Publication Status').tagName, 'BUTTON');
        assert.equal(screen.getByLabelText('Physical Condition & Distinctive Traits').tagName, 'TEXTAREA');
        assert.equal(screen.getByLabelText('Internal Notes').tagName, 'TEXTAREA');
    });
});
