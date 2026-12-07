import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, beforeEach, describe, it} from 'node:test';
import typescript from 'typescript';
import * as locationTypes from '../../lib/location-type.ts';
import * as locationValidation from '../../lib/validations/location.ts';

const require = createRequire(import.meta.url);
const React = require('react');
const source = await readFile(new URL('./location-create-form.tsx', import.meta.url), 'utf8');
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
let cacheEvictions;
const client = {
    cache: {
        evict: (...args) => cacheEvictions.push(args),
        gc: () => {
        },
    },
};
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
        if (specifier === 'next/link') {
            function MockNextLink({href, children}) {
                return React.createElement('a', {href}, children);
            }

            return MockNextLink;
        }
        if (specifier === 'next/navigation') return {useRouter: () => ({push: (path) => routerPushes.push(path)})};
        if (specifier === '@apollo/client/react') {
            return {
                useApolloClient: () => client,
                useMutation: () => [async (options) => {
                    mutationCalls.push(options);
                    return mutationHandler(options);
                }, {loading: false}],
            };
        }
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
        if (specifier === 'react-hook-form') return require('react-hook-form');
        if (specifier === '@hookform/resolvers/zod') return require('@hookform/resolvers/zod');
        if (specifier === '@hugeicons/react') return {HugeiconsIcon: () => React.createElement('span')};
        if (specifier === '@hugeicons/core-free-icons') {
            return {
                CheckmarkCircle02Icon: {name: 'check'},
                LandPlotIcon: {name: 'landplot'},
                Loading03Icon: {name: 'loading'},
                PrinterIcon: {name: 'printer'},
            };
        }
        if (specifier === '@/components/ui/alert') {
            return {
                Alert: ({children, ...props}) => React.createElement('div', {role: 'alert', ...props}, children),
                AlertDescription: wrapper('p'),
                AlertTitle: wrapper('h2'),
            };
        }
        if (specifier === '@/components/ui/button') {
            return {Button: ({children, ...props}) => React.createElement('button', props, children)};
        }
        if (specifier === '@/components/ui/button-group') {
            return {
                ButtonGroup: wrapper('div'),
                ButtonGroupText: ({children}) => React.createElement('span', null, children)
            };
        }
        if (specifier === '@/components/ui/label') return {Label: wrapper('label')};
        if (specifier === '@/components/ui/card') {
            return {
                Card: wrapper('div'),
                CardContent: wrapper('div'),
                CardDescription: wrapper('p'),
                CardFooter: wrapper('div'),
                CardHeader: wrapper('header'),
                CardTitle: wrapper('h2'),
            };
        }
        if (specifier === '@/components/ui/dialog') {
            return {
                Dialog: ({open, children}) => open ? React.createElement(React.Fragment, null, children) : null,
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
        if (specifier === '@/components/ui/input') return {Input: (props) => React.createElement('input', props)};
        if (specifier === '@/components/ui/select') {
            const SelectContext = React.createContext(null);

            function MockSelect({children, value, onValueChange, items, disabled}) {
                return React.createElement(SelectContext.Provider, {
                    value: {
                        value,
                        onValueChange,
                        items,
                        disabled
                    }
                }, children);
            }

            return {
                Select: MockSelect,
                SelectContent: wrapper('div'),
                SelectGroup: wrapper('div'),
                SelectItem: ({children, value}) => {
                    const select = React.useContext(SelectContext);
                    return React.createElement('button', {
                        type: 'button',
                        disabled: select.disabled,
                        onClick: () => select.onValueChange(value)
                    }, children);
                },
                SelectTrigger: ({
                                    children,
                                    ...props
                                }) => React.createElement('button', {type: 'button', ...props}, children),
                SelectValue: ({placeholder}) => {
                    const select = React.useContext(SelectContext);
                    return React.createElement('span', null, select.items?.find((item) => item.value === select.value)?.label ?? select.value ?? placeholder);
                },
            };
        }
        if (specifier === '@/components/ui/textarea') return {Textarea: (props) => React.createElement('textarea', props)};
        if (specifier === '@/components/ui/toast') return {toast: {add: (toast) => toastCalls.push(toast)}};
        if (specifier === '@/lib/printer/label-templates') return {locationLabelTemplate: {id: 'location-label-template'}};
        if (specifier === '@/lib/location-type') return locationTypes;
        if (specifier === '@/app/locations/new/queries') return {CREATE_LOCATION: createMutation};
        if (specifier === '@/components/locations/change-location-parent-dialog') {
            return {
                ChangeLocationParentDialog: ({open}) => open
                    ? React.createElement('section', {role: 'dialog', 'aria-label': 'Set Parent Location Dialog'})
                    : null,
            };
        }
        if (specifier === '@/lib/apollo/location-cache') return require('../../lib/apollo/location-cache.ts');
        if (specifier === '@/lib/validations/location') return locationValidation;
        throw new Error(`Unexpected dependency: ${specifier}`);
    },
    componentModule,
    componentModule.exports,
);

const {LocationCreateForm} = componentModule.exports;

describe('LocationCreateForm success dialog', {concurrency: false}, () => {
    beforeEach(() => {
        dom.window.localStorage.clear();
        routerPushes.length = 0;
        mutationCalls.length = 0;
        printCalls.length = 0;
        toastCalls.length = 0;
        printerConnected = true;
        printerPrinting = false;
        printHandler = async () => true;
        cacheEvictions = [];
        mutationHandler = async () => ({
            data: {
                create_archive_location_item: {
                    id: 'created-1', name: 'Storage Room', slug: 'storage-room', type: 'site',
                }
            }
        });
    });

    afterEach(() => {
        cleanup();
        autoprintSubscribers.clear();
        dom.window.localStorage.clear();
    });

    it('asks before leaving once something is entered, until the location is created', async () => {
        render(React.createElement(LocationCreateForm));
        const guard = () => screen.getByTestId('unsaved-guard').dataset.active;
        assert.equal(guard(), 'false');

        fireEvent.change(screen.getByLabelText(/Name/), {target: {value: 'Storage Room'}});
        fireEvent.click(screen.getByRole('button', {name: 'Physical Location'}));
        await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
        assert.equal(guard(), 'true');

        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Create Location'}));
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        assert.equal(guard(), 'false');
    });

    it('opens the created dialog with a separate Set Parent action and supports creating another', async () => {
        render(React.createElement(LocationCreateForm));
        fireEvent.change(screen.getByLabelText(/Name/), {target: {value: 'Storage Room'}});
        fireEvent.click(screen.getByRole('button', {name: 'Physical Location'}));
        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Create Location'}));
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        assert.deepEqual(mutationCalls, [{
            variables: {
                data: {
                    name: 'Storage Room',
                    status: 'published',
                    type: 'site'
                }
            }
        }]);
        assert.deepEqual(cacheEvictions, [
            [{id: 'ROOT_QUERY', fieldName: 'archive_location'}],
            [{id: 'ROOT_QUERY', fieldName: 'archive_location_aggregated'}],
        ]);
        assert.ok(screen.getByRole('heading', {name: 'Location #created-1 Created'}));
        assert.ok(screen.getByRole('button', {name: 'Set Parent Location'}));
        assert.equal(routerPushes.length, 0);

        fireEvent.click(screen.getByRole('button', {name: 'Set Parent Location'}));
        assert.ok(screen.getByRole('dialog', {name: 'Set Parent Location Dialog'}));

        fireEvent.click(screen.getByRole('button', {name: 'Create Another'}));
        assert.equal(screen.queryByRole('heading', {name: 'Location #created-1 Created'}), null);
        assert.equal(screen.getByLabelText(/Name/).value, '');
        assert.equal(screen.getByLabelText(/Type/).textContent, 'Select Type');
    });

    it('shows the autoprint alert before the submit button only while enabled', () => {
        render(React.createElement(LocationCreateForm));
        assert.equal(screen.queryByRole('alert'), null);

        act(() => setMockLabelAutoprint(true));
        const alert = screen.getByRole('alert');
        const submitButton = screen.getByRole('button', {name: 'Create Location'});
        assert.match(alert.textContent, /Label Autoprint is on/);
        assert.ok(submitButton.compareDocumentPosition(alert) & dom.window.Node.DOCUMENT_POSITION_PRECEDING);

        act(() => setMockLabelAutoprint(false));
        assert.equal(screen.queryByRole('alert'), null);
    });

    it('requires a type and submits each selected enum value', async () => {
        for (const [label, value] of [['Physical Location', 'site'], ['Zone', 'zone'], ['Container', 'container']]) {
            mutationCalls.length = 0;
            render(React.createElement(LocationCreateForm));
            fireEvent.change(screen.getByLabelText(/Name/), {target: {value: 'Storage Room'}});
            await act(async () => fireEvent.click(screen.getByRole('button', {name: 'Create Location'})));
            assert.equal(mutationCalls.length, 0);
            assert.ok(screen.getByText('Select a location type'));
            assert.equal(screen.getByLabelText(/Type/).getAttribute('aria-invalid'), 'true');

            await act(async () => fireEvent.click(screen.getByRole('button', {name: label})));
            assert.equal(screen.getByLabelText(/Type/).textContent, label);
            await act(async () => fireEvent.click(screen.getByRole('button', {name: 'Create Location'})));
            assert.equal(mutationCalls[0].variables.data.type, value);
            cleanup();
        }
    });

    it('prints one or two labels with the created location data returned by the server', async () => {
        render(React.createElement(LocationCreateForm));
        fireEvent.change(screen.getByLabelText(/Name/), {target: {value: 'Storage Room'}});
        fireEvent.click(screen.getByRole('button', {name: 'Physical Location'}));
        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Create Location'}));
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: '1x'}));
            fireEvent.click(screen.getByRole('button', {name: '2x'}));
        });

        assert.deepEqual(printCalls, [
            [{
                id: 'created-1',
                name: 'Storage Room',
                slug: 'storage-room',
                type: 'site'
            }, {id: 'location-label-template'}, {copies: 1}],
            [{
                id: 'created-1',
                name: 'Storage Room',
                slug: 'storage-room',
                type: 'site'
            }, {id: 'location-label-template'}, {copies: 2}],
        ]);
        assert.deepEqual(toastCalls, [
            {type: 'success', description: 'Labels printed.'},
            {type: 'success', description: 'Labels printed.'},
        ]);
    });

    it('automatically prints one label using the latest setting and created location data', async () => {
        render(React.createElement(LocationCreateForm));
        fireEvent.change(screen.getByLabelText(/Name/), {target: {value: 'Storage Room'}});
        fireEvent.click(screen.getByRole('button', {name: 'Physical Location'}));
        dom.window.localStorage.setItem('LABEL_AUTOPRINT', 'true');
        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Create Location'}));
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        assert.deepEqual(printCalls, [[
            {id: 'created-1', name: 'Storage Room', slug: 'storage-room', type: 'site'},
            {id: 'location-label-template'},
            {copies: 1},
        ]]);
        assert.ok(screen.getByRole('heading', {name: 'Location #created-1 Created'}));
    });

    it('does not automatically print when disabled or when location creation fails', async () => {
        render(React.createElement(LocationCreateForm));
        fireEvent.change(screen.getByLabelText(/Name/), {target: {value: 'Storage Room'}});
        fireEvent.click(screen.getByRole('button', {name: 'Physical Location'}));
        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Create Location'}));
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        assert.deepEqual(printCalls, []);
        cleanup();

        dom.window.localStorage.setItem('LABEL_AUTOPRINT', 'true');
        mutationHandler = async () => {
            throw new Error('Creation failed');
        };
        render(React.createElement(LocationCreateForm));
        fireEvent.change(screen.getByLabelText(/Name/), {target: {value: 'Storage Room'}});
        fireEvent.click(screen.getByRole('button', {name: 'Physical Location'}));
        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Create Location'}));
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        assert.deepEqual(printCalls, []);
        assert.ok(screen.getByText('Creation failed'));
        assert.equal(screen.queryByRole('heading', {name: 'Location #created-1 Created'}), null);
    });

    it('does not start an automatic print while the printer is busy', async () => {
        dom.window.localStorage.setItem('LABEL_AUTOPRINT', 'true');
        printerPrinting = true;
        render(React.createElement(LocationCreateForm));
        fireEvent.change(screen.getByLabelText(/Name/), {target: {value: 'Storage Room'}});
        fireEvent.click(screen.getByRole('button', {name: 'Physical Location'}));
        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Create Location'}));
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        assert.deepEqual(printCalls, []);
        assert.ok(screen.getByRole('heading', {name: 'Location #created-1 Created'}));
        assert.deepEqual(toastCalls.at(-1), {
            type: 'error',
            description: 'Printer is busy. Please wait for the current print job to finish.',
        });
    });

    it('keeps location creation successful if automatic printing is unavailable or fails', async () => {
        dom.window.localStorage.setItem('LABEL_AUTOPRINT', 'true');
        printerConnected = false;
        render(React.createElement(LocationCreateForm));
        fireEvent.change(screen.getByLabelText(/Name/), {target: {value: 'Storage Room'}});
        fireEvent.click(screen.getByRole('button', {name: 'Physical Location'}));
        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Create Location'}));
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        assert.ok(screen.getByRole('heading', {name: 'Location #created-1 Created'}));
        assert.equal(printCalls.length, 0);
        assert.equal(toastCalls.at(-1).type, 'error');
        cleanup();

        printerConnected = true;
        printHandler = async () => false;
        render(React.createElement(LocationCreateForm));
        fireEvent.change(screen.getByLabelText(/Name/), {target: {value: 'Storage Room'}});
        fireEvent.click(screen.getByRole('button', {name: 'Physical Location'}));
        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Create Location'}));
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        assert.ok(screen.getByRole('heading', {name: 'Location #created-1 Created'}));
        assert.equal(printCalls.length, 1);
        assert.deepEqual(toastCalls.at(-1), {type: 'error', description: 'Label print failed.'});
    });

    it('disables printing when the printer is disconnected or busy', async () => {
        printerConnected = false;
        render(React.createElement(LocationCreateForm));
        fireEvent.change(screen.getByLabelText(/Name/), {target: {value: 'Storage Room'}});
        fireEvent.click(screen.getByRole('button', {name: 'Physical Location'}));
        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Create Location'}));
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        assert.equal(screen.getByRole('button', {name: '1x'}).disabled, true);
        cleanup();

        printerConnected = true;
        printerPrinting = true;
        render(React.createElement(LocationCreateForm));
        fireEvent.change(screen.getByLabelText(/Name/), {target: {value: 'Storage Room'}});
        fireEvent.click(screen.getByRole('button', {name: 'Physical Location'}));
        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Create Location'}));
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        assert.equal(screen.getByRole('button', {name: '2x'}).disabled, true);
    });

    it('reports unsuccessful and rejected print jobs without closing the dialog', async () => {
        render(React.createElement(LocationCreateForm));
        fireEvent.change(screen.getByLabelText(/Name/), {target: {value: 'Storage Room'}});
        fireEvent.click(screen.getByRole('button', {name: 'Physical Location'}));
        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Create Location'}));
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        printHandler = async () => false;
        await act(async () => fireEvent.click(screen.getByRole('button', {name: '1x'})));
        assert.deepEqual(toastCalls.at(-1), {type: 'error', description: 'Label print failed.'});

        printHandler = async () => {
            throw new Error('Printer unavailable');
        };
        await act(async () => fireEvent.click(screen.getByRole('button', {name: '2x'})));
        assert.deepEqual(toastCalls.at(-1), {
            type: 'error',
            description: 'An error occurred while printing the label.'
        });
        assert.ok(screen.getByRole('heading', {name: 'Location #created-1 Created'}));
    });
});