import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, beforeEach, describe, it} from 'node:test';
import typescript from 'typescript';

const require = createRequire(import.meta.url);
const React = require('react');

function compile(source, jsx = false) {
    return typescript.transpileModule(source, {
        compilerOptions: {
            esModuleInterop: true,
            ...(jsx ? {jsx: typescript.JsxEmit.ReactJSX} : {}),
            module: typescript.ModuleKind.CommonJS,
            target: typescript.ScriptTarget.ES2020,
        },
    }).outputText;
}

function loadModule(compiled, resolve) {
    const loaded = {exports: {}};
    new Function('require', 'module', 'exports', compiled)(resolve, loaded, loaded.exports);
    return loaded.exports;
}

const assetLifecycle = require('../../lib/asset-lifecycle.ts');
const assetValidation = loadModule(
    compile(await readFile(new URL('../../lib/validations/asset.ts', import.meta.url), 'utf8')),
    (specifier) => {
        if (specifier === 'zod') return require('zod');
        if (specifier === '@/lib/asset-lifecycle') return assetLifecycle;
        throw new Error(`Unexpected asset validation dependency: ${specifier}`);
    },
);
const compiled = compile(await readFile(new URL('./asset-create-form.tsx', import.meta.url), 'utf8'), true);

const dom = new JSDOM('<!doctype html><html><body></body></html>', {url: 'http://localhost'});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.MutationObserver = dom.window.MutationObserver;
Object.defineProperty(globalThis, 'navigator', {value: dom.window.navigator, configurable: true});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const {act, cleanup, fireEvent, render, screen} = await import('@testing-library/react');
const createMutation = {name: 'CREATE_ASSET'};
const serialQuery = {name: 'LOOKUP_ASSET_BY_SERIAL'};
const assetLabelTemplate = {name: 'asset template'};
const client = {
    query: async (options) => {
        serialQueries.push(options);
        return serialLookup(options);
    },
};
const linkedProduct = {id: '12', imei: '356938035643809', model_id: null};
const routerPushes = [];
const mutationCalls = [];
const serialQueries = [];
const invalidationCalls = [];
const printCalls = [];
const toastCalls = [];
let mutationHandler;
let serialLookup;
let locationDialogProps;
let printerConnected;
let autoprint;
let selectChange;
let locationLookupHandler = async (id) => ({id});
const shelf = {id: 'loc-9', name: 'Shelf 9', slug: 'shelf-9', type: 'shelf'};

const createdAsset = {id: 'a-1', name: 'Display case', type: null, serial: null};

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

function MockLink({href, children}) {
    return React.createElement('a', {href}, children);
}

const MockTextarea = React.forwardRef(function MockTextarea(props, ref) {
    return React.createElement('textarea', {...props, ref});
});

const {AssetCreateForm} = loadModule(compiled, (specifier) => {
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
    if (specifier === 'next/link') return MockLink;
    if (specifier === 'next/navigation') return {useRouter: () => ({push: (path) => routerPushes.push(path)})};
    if (specifier === '@apollo/client/react') {
        return {
            useApolloClient: () => client,
            useMutation: (mutation) => {
                assert.equal(mutation, createMutation);
                return [async (options) => {
                    mutationCalls.push(options);
                    return mutationHandler(options);
                }, {loading: false}];
            },
        };
    }
    if (specifier === 'react-hook-form') return require('react-hook-form');
    if (specifier === '@hookform/resolvers/zod') return require('@hookform/resolvers/zod');
    if (specifier === '@hugeicons/react') return {HugeiconsIcon: () => React.createElement('span')};
    if (specifier === '@hugeicons/core-free-icons') return new Proxy({}, {get: () => ({})});
    if (specifier === '@/components/ui/button') {
        return {
            Button: ({children, render, nativeButton, ...props}) => render
                ? React.cloneElement(render, {...props, 'data-native-button': String(nativeButton)}, children)
                : React.createElement('button', props, children),
        };
    }
    if (specifier === '@/components/ui/input') return {Input: MockInput};
    if (specifier === '@/components/ui/textarea') return {Textarea: MockTextarea};
    if (specifier === '@/components/ui/switch') {
        return {
            Switch: ({checked, onCheckedChange, ...props}) => React.createElement('input', {
                ...props,
                type: 'checkbox',
                checked,
                onChange: (event) => onCheckedChange(event.target.checked),
            }),
        };
    }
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
                React.createElement('button', {type: 'button', onClick: () => onOpenChange(false)}, 'Dismiss dialog'),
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
            Select: ({children, onValueChange}) => {
                selectChange = onValueChange;
                return React.createElement(React.Fragment, null, children);
            },
            SelectContent: wrapper('div'),
            SelectItem: ({children, value}) => React.createElement('button', {
                type: 'button',
                onClick: () => selectChange(value),
            }, children),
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
            FieldContent: wrapper('div'),
            FieldDescription: wrapper('p'),
            FieldError: wrapper('div'),
            FieldGroup: wrapper('div'),
            FieldLabel: wrapper('label'),
            FieldTitle: wrapper('span'),
        };
    }
    if (specifier === '@/components/ui/alert') {
        return {Alert: wrapper('div'), AlertDescription: wrapper('p'), AlertTitle: wrapper('h2')};
    }
    if (specifier === '@/components/ui/button-group') return {
        ButtonGroup: wrapper('div'),
        ButtonGroupText: wrapper('span')
    };
    if (specifier === '@/components/ui/label') return {Label: wrapper('label')};
    if (specifier === '@/components/ui/toast') return {toast: {add: (toast) => toastCalls.push(toast)}};
    if (specifier === '@/components/products/product-image-capture') return {ProductImageCapture: () => null};
    if (specifier === '@/hooks/use-printer') {
        return {
            usePrinter: () => ({
                isConnected: printerConnected,
                isPrinting: false,
                printLabel: async (...args) => {
                    printCalls.push(args);
                    return true;
                },
            }),
        };
    }
    if (specifier === '@/hooks/use-local-configuration') {
        return {
            getLabelAutoprint: () => autoprint,
            useLabelAutoprintEnabled: () => autoprint,
            getLastLocation: () => JSON.parse(dom.window.localStorage.getItem('LAST_LOCATION') ?? 'null'),
            setLastLocation: (value) => dom.window.localStorage.setItem('LAST_LOCATION', JSON.stringify(value)),
        };
    }
    if (specifier === '@/app/locations/location-queries') {
        return {lookupLocationById: (_client, id) => locationLookupHandler(id)};
    }
    if (specifier === '@/components/locations/location-select') {
        return {
            getLocationTitle: (location) => location.name || `Location ${location.id}`,
            LocationSelect: ({selectedLocation, onChange, disabled}) => React.createElement(React.Fragment, null,
                React.createElement('output', {'data-testid': 'selected-location'}, selectedLocation?.id ?? ''),
                React.createElement('button', {type: 'button', disabled, onClick: () => onChange(shelf)}, 'Pick Shelf'),
                React.createElement('button', {
                    type: 'button',
                    disabled,
                    onClick: () => onChange(null)
                }, 'Remove location'),
            ),
        };
    }
    if (specifier === '@/lib/auth/access-token') return {getAccessToken: async () => 'token'};
    if (specifier === '@/lib/apollo/asset-cache') {
        return {
            invalidateAssetCache: async (...args) => {
                invalidationCalls.push(args);
                return true;
            },
        };
    }
    if (specifier === '@/lib/printer/label-templates') return {assetLabelTemplate};
    if (specifier === '@/lib/asset-lifecycle') return assetLifecycle;
    if (specifier === '@/lib/validations/asset') return assetValidation;
    if (specifier === '@/app/assets/queries') return {
        CREATE_ASSET: createMutation,
        LOOKUP_ASSET_BY_SERIAL: serialQuery
    };
    if (specifier === '@/components/ui/tooltip') {
        return {
            Tooltip: ({children}) => React.createElement(React.Fragment, null, children),
            TooltipContent: () => null,
            TooltipTrigger: ({children}) => React.createElement(React.Fragment, null, children),
        };
    }
    if (specifier === '@/components/assets/asset-type-combobox') {
        return {
            AssetTypeCombobox: ({id, value, onChange, disabled}) => React.createElement('input', {
                id,
                value,
                disabled,
                onChange: (event) => onChange(event.target.value),
            }),
        };
    }
    if (specifier === '@/components/assets/product-select') {
        return {
            ProductSelect: ({selectedProduct, onChange, disabled}) => selectedProduct
                ? React.createElement('button', {type: 'button', disabled, onClick: () => onChange(null)},
                    `Linked product ${selectedProduct.id}`)
                : React.createElement('button', {type: 'button', disabled, onClick: () => onChange(linkedProduct)},
                    'Select Product 12'),
        };
    }
    if (specifier === '@/components/assets/change-asset-location-dialog') {
        return {
            ChangeAssetLocationDialog: (props) => {
                locationDialogProps = props;
                return props.open ? React.createElement('section', {'aria-label': 'Change asset location'}) : null;
            },
        };
    }
    throw new Error(`Unexpected asset form dependency: ${specifier}`);
});

async function flush() {
    for (let index = 0; index < 5; index += 1) {
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
    }
}

function type(label, value) {
    fireEvent.change(screen.getByLabelText(label), {target: {value}});
}

async function click(name) {
    await act(async () => {
        fireEvent.click(screen.getByRole('button', {name}));
    });
    await flush();
}

async function checkSerial(serial) {
    type('Serial Number', serial);
    await click('Check Serial');
}

const expectedData = {
    name: 'Display case',
    type: undefined,
    serial: 'SN-1',
    lifecycle: 'stored',
    is_museum_article: false,
    description: undefined,
    product: undefined,
    location: undefined,
    reference_photo: undefined,
};

beforeEach(() => {
    mutationHandler = async () => ({data: {create_asset_item: createdAsset}});
    serialLookup = async () => ({data: {asset: []}});
    printerConnected = true;
    autoprint = false;
    locationDialogProps = undefined;
    locationLookupHandler = async (id) => ({id});
    dom.window.localStorage.clear();
    window.scrollTo = () => undefined;
});

afterEach(() => {
    cleanup();
    for (const calls of [routerPushes, mutationCalls, serialQueries, invalidationCalls, printCalls, toastCalls]) {
        calls.length = 0;
    }
});

describe('AssetCreateForm', {concurrency: false}, () => {
    it('keeps the product select and details locked until the serial is checked', () => {
        render(React.createElement(AssetCreateForm));

        assert.equal(screen.getByRole('button', {name: 'Register Asset'}).disabled, true);
        assert.equal(screen.getByRole('button', {name: 'Select Product 12'}).disabled, true);
        assert.ok(screen.getByLabelText(/^Name/).closest('fieldset').disabled);
    });

    it('requires a serial before checking it', async () => {
        render(React.createElement(AssetCreateForm));

        await checkSerial('   ');

        assert.equal(screen.getByText('Serial Number is required').id, 'serial-scan-error');
        assert.equal(serialQueries.length, 0);
    });

    it('checks the serial against existing assets, then creates the asset with it', async () => {
        render(React.createElement(AssetCreateForm));

        await checkSerial('  SN-1 ');

        assert.deepEqual(serialQueries, [{
            query: serialQuery,
            variables: {serial: 'SN-1'},
            fetchPolicy: 'network-only',
        }]);
        assert.equal(screen.getByLabelText('Serial Number').readOnly, true);
        assert.equal(screen.getByLabelText(/^Name/).closest('fieldset').disabled, false);

        type(/^Name/, '  Display case ');
        await click('Register Asset');

        assert.deepEqual(mutationCalls.map((call) => call.variables), [{data: expectedData}]);
        assert.deepEqual(invalidationCalls, [[client]]);
        assert.deepEqual(toastCalls, [{type: 'success', description: 'Asset #a-1 registered successfully'}]);
        assert.match(screen.getByRole('dialog').textContent, /Asset #a-1 Registered/);
        assert.equal(screen.getByRole('link').getAttribute('href'), '/asset/a-1');
        assert.equal(printCalls.length, 0);
    });

    it('creates an asset without a serial when the check is skipped', async () => {
        render(React.createElement(AssetCreateForm));

        await click('Skip');
        type(/^Name/, 'Display case');
        await click('Register Asset');

        assert.equal(serialQueries.length, 0);
        assert.deepEqual(mutationCalls[0].variables.data, {...expectedData, serial: undefined});
    });

    it('warns about a duplicate serial and lets the user go back', async () => {
        serialLookup = async () => ({data: {asset: [{id: 'a-9', name: 'Old kit', type: 'Display', serial: 'SN-1'}]}});
        render(React.createElement(AssetCreateForm));

        await checkSerial('SN-1');

        const dialog = screen.getByRole('dialog');
        assert.match(dialog.textContent, /Asset already exists/);
        assert.match(dialog.textContent, /Display · Old kit/);
        assert.equal(screen.getByRole('link', {name: '#a-9'}).getAttribute('href'), '/asset/a-9');
        assert.equal(screen.getByLabelText(/^Name/).closest('fieldset').disabled, true);

        await click('I messed up! Go back!');

        assert.equal(screen.queryByRole('dialog'), null);
        assert.equal(screen.getByLabelText('Serial Number').value, '');
        assert.equal(screen.getByLabelText(/^Name/).closest('fieldset').disabled, true);
    });

    it('continues with a duplicate serial when confirmed', async () => {
        serialLookup = async () => ({data: {asset: [{id: 'a-9', name: null, type: null, serial: 'SN-1'}]}});
        render(React.createElement(AssetCreateForm));

        await checkSerial('SN-1');
        await click('Continue anyway');
        type(/^Name/, 'Display case');
        await click('Register Asset');

        assert.deepEqual(mutationCalls[0].variables.data, expectedData);
    });

    it('reports a failed serial check and stays on the serial step', async () => {
        serialLookup = async () => {
            throw new Error('Network unavailable');
        };
        render(React.createElement(AssetCreateForm));

        await checkSerial('SN-1');

        assert.ok(screen.getByText('Could not check this serial number. Please try again.'));
        assert.equal(screen.getByLabelText(/^Name/).closest('fieldset').disabled, true);
    });

    it('sends the chosen details and the product picked in the product select', async () => {
        render(React.createElement(AssetCreateForm));
        await checkSerial('SN-1');

        await click('Select Product 12');
        assert.ok(screen.getByRole('button', {name: 'Linked product 12'}));
        type(/^Name/, 'Charger');
        type('Type', 'Accessory');
        type('Description', 'Boxed');
        fireEvent.click(screen.getByRole('button', {name: 'Reserved'}));
        fireEvent.click(screen.getByLabelText(/^Museum Article/));
        await click('Register Asset');

        assert.deepEqual(mutationCalls[0].variables.data, {
            name: 'Charger',
            type: 'Accessory',
            serial: 'SN-1',
            lifecycle: 'reserved',
            is_museum_article: true,
            description: 'Boxed',
            product: {id: '12'},
            location: undefined,
            reference_photo: undefined,
        });
    });

    it('requires a name once the serial is checked', async () => {
        render(React.createElement(AssetCreateForm));
        await checkSerial('SN-1');

        await click('Register Asset');

        assert.ok(screen.getByText('Name is required'));
        assert.equal(mutationCalls.length, 0);
    });

    it('reports a create failure and keeps the form', async () => {
        mutationHandler = async () => {
            throw new Error('Forbidden');
        };
        render(React.createElement(AssetCreateForm));
        await checkSerial('SN-1');
        type(/^Name/, 'Charger');

        await click('Register Asset');

        assert.deepEqual(toastCalls, [{type: 'error', description: 'Forbidden'}]);
        assert.equal(invalidationCalls.length, 0);
        assert.equal(screen.queryByRole('dialog'), null);
        assert.equal(screen.getByLabelText(/^Name/).value, 'Charger');
    });

    it('sets the location of the created asset from the success dialog', async () => {
        render(React.createElement(AssetCreateForm));
        await checkSerial('SN-1');
        type(/^Name/, 'Display case');
        await click('Register Asset');

        assert.equal(locationDialogProps.open, false);
        await click('Set Location');

        assert.ok(screen.getByRole('region', {name: 'Change asset location'}));
        assert.equal(locationDialogProps.assetId, 'a-1');
        assert.equal(locationDialogProps.currentLocation, null);

        await act(async () => {
            locationDialogProps.onLocationChanged({id: 'loc-1', name: 'Storage'});
            locationDialogProps.onOpenChange(false);
        });
        assert.deepEqual(locationDialogProps.currentLocation, {id: 'loc-1', name: 'Storage'});
        assert.equal(screen.queryByRole('region', {name: 'Change asset location'}), null);
    });

    it('autoprints two asset labels when enabled, and prints more from the dialog', async () => {
        autoprint = true;
        render(React.createElement(AssetCreateForm));
        await checkSerial('SN-1');
        type(/^Name/, 'Charger');

        await click('Register Asset');

        assert.deepEqual(printCalls, [[createdAsset, assetLabelTemplate, {copies: 2}]]);
        await click('1x');
        assert.deepEqual(printCalls.at(-1), [createdAsset, assetLabelTemplate, {copies: 1}]);
    });

    it('starts again from the serial step after Add Another', async () => {
        render(React.createElement(AssetCreateForm));
        await checkSerial('SN-1');
        await click('Select Product 12');
        type(/^Name/, 'Display case');
        await click('Register Asset');

        await click('Add Another');

        assert.equal(screen.queryByRole('dialog'), null);
        assert.equal(screen.getByLabelText('Serial Number').value, '');
        assert.equal(screen.getByLabelText('Serial Number').readOnly, false);
        assert.equal(screen.getByLabelText(/^Name/).value, '');
        assert.ok(screen.getByRole('button', {name: 'Select Product 12'}));
        assert.equal(screen.getByLabelText(/^Name/).closest('fieldset').disabled, true);
    });

    it('opens the assets list from the success dialog', async () => {
        render(React.createElement(AssetCreateForm));
        await checkSerial('SN-1');
        type(/^Name/, 'Charger');
        await click('Register Asset');

        await click('Assets List');

        assert.deepEqual(routerPushes, ['/assets']);
    });

    describe('location', () => {
        const remember = (location) => dom.window.localStorage.setItem('LAST_LOCATION', JSON.stringify(location));
        const remembered = () => JSON.parse(dom.window.localStorage.getItem('LAST_LOCATION') ?? 'null');
        const selected = () => screen.getByTestId('selected-location').textContent;
        const created = (variables) => ({
            data: {
                create_asset_item: {
                    ...createdAsset,
                    location: variables.data.location ? {...shelf, id: variables.data.location.id} : null,
                },
            },
        });

        async function renderForm() {
            await act(async () => {
                render(React.createElement(AssetCreateForm));
            });
        }

        async function register() {
            await checkSerial('SN-1');
            type(/^Name/, 'Display case');
            await click('Register Asset');
        }

        beforeEach(() => {
            mutationHandler = async ({variables}) => created(variables);
        });

        it('starts without a location when none is remembered', async () => {
            await renderForm();
            assert.equal(selected(), '');
            assert.equal(screen.queryByText(/Remembered from last time/), null);
        });

        it('keeps the location locked until the serial is checked', async () => {
            await renderForm();
            assert.equal(screen.getByRole('button', {name: 'Pick Shelf'}).disabled, true);
        });

        it('suggests the remembered location without counting it as an unsaved change', async () => {
            remember(shelf);
            await renderForm();

            assert.equal(selected(), 'loc-9');
            assert.ok(screen.getByText(/Remembered from last time/));
            assert.equal(screen.getByTestId('unsaved-guard').dataset.active, 'false');
        });

        it('drops a remembered location that no longer exists, but keeps it if the check fails', async () => {
            remember(shelf);
            locationLookupHandler = async () => null;
            await renderForm();
            assert.equal(selected(), '');
            assert.equal(remembered(), null);
            cleanup();

            remember(shelf);
            locationLookupHandler = async () => {
                throw new Error('offline');
            };
            await renderForm();
            assert.equal(selected(), 'loc-9');
            assert.deepEqual(remembered(), shelf);
        });

        it('registers the asset at the suggested location and says so in the dialog', async () => {
            remember(shelf);
            await renderForm();
            await register();

            assert.deepEqual(mutationCalls[0].variables.data.location, {id: 'loc-9', slug: 'shelf-9'});
            assert.match(screen.getByTestId('created-location').textContent, /Recorded to\s*Shelf 9/);
            assert.ok(screen.getByRole('button', {name: 'Change Location'}));
            assert.deepEqual(remembered(), shelf);
        });

        it('sends no location, and forgets the remembered one, when it is removed', async () => {
            remember(shelf);
            await renderForm();
            await checkSerial('SN-1');
            await click('Remove location');
            assert.equal(screen.queryByText(/Remembered from last time/), null);
            type(/^Name/, 'Display case');
            await click('Register Asset');

            assert.equal(mutationCalls[0].variables.data.location, undefined);
            assert.match(screen.getByTestId('created-location').textContent, /No location recorded yet/);
            assert.ok(screen.getByRole('button', {name: 'Set Location'}));
            assert.equal(remembered(), null);
        });

        it('remembers a location chosen by hand for the next asset', async () => {
            await renderForm();
            await checkSerial('SN-1');
            await click('Pick Shelf');
            type(/^Name/, 'Display case');
            await click('Register Asset');
            assert.deepEqual(remembered(), shelf);

            await click('Add Another');
            assert.equal(selected(), 'loc-9');
            assert.ok(screen.getByText(/Remembered from last time/));
        });

        it('starts the next asset with no location after one registered without', async () => {
            await renderForm();
            await register();
            await click('Add Another');

            assert.equal(selected(), '');
        });

        it('suggests a location set from the success dialog for the next asset', async () => {
            await renderForm();
            await register();
            const moved = {id: 'loc-3', name: 'Drawer 3', slug: 'drawer-3', type: 'drawer'};
            await act(async () => {
                locationDialogProps.onLocationChanged(moved);
            });

            assert.match(screen.getByTestId('created-location').textContent, /Recorded to\s*Drawer 3/);
            assert.deepEqual(remembered(), moved);

            await click('Add Another');
            assert.equal(selected(), 'loc-3');
        });
    });
});
