import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, beforeEach, describe, it} from 'node:test';
import typescript from 'typescript';
import {checkLocationParent} from '../../app/locations/location-queries.ts';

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
const compiled = compile(await readFile(new URL('./quick-scan.tsx', import.meta.url), 'utf8'));
const scanActionBarCompiled = compile(await readFile(new URL('../scan/scan-action-bar.tsx', import.meta.url), 'utf8'));
const dom = new JSDOM('<!doctype html><html><body></body></html>', {url: 'http://localhost'});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.MutationObserver = dom.window.MutationObserver;
Object.defineProperty(globalThis, 'navigator', {value: dom.window.navigator, configurable: true});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const {act, cleanup, fireEvent, render, screen} = await import('@testing-library/react');
const apolloClient = {name: 'Apollo client'};
const productOne = {
    id: '1',
    status: 'published',
    imei: '356938035643809',
    description: null,
    location: {id: '10', name: 'Shelf A', slug: null, type: null},
    model_id: {id: 'm1', name: 'Nokia 3310', display_name: null, brand_id: {id: 'b1', name: 'Nokia'}},
};
const productTwo = {...productOne, id: '2', imei: '490154203237518', location: null};
// Location hierarchy: Building (40) and Room 1 (30) are roots; Shelf B (20) sits inside Room 1.
const locations = {
    20: {id: '20', name: 'Shelf B', location: {id: '30', name: 'Room 1'}},
    30: {id: '30', name: 'Room 1', location: null},
    40: {id: '40', name: 'Building', location: null},
};
const location = locations[20];
const assets = {
    5: {id: '5', name: 'Charger', location: {id: '10', name: 'Shelf A', slug: null, type: null}},
    6: {id: '6', name: 'Cable', location: null},
};
const changeProductLocationMutation = {name: 'CHANGE_PRODUCT_LOCATION'};
const changeAssetLocationMutation = {name: 'CHANGE_ASSET_LOCATION'};
const updateLocationParentMutation = {name: 'UPDATE_LOCATION_PARENT'};
let productLookupCalls;
let locationLookupCalls;
let assetLookupCalls;
let assetLookupHandler;
let assetInvalidationCalls;
let assetInvalidationResult;
let mutationCalls;
let mutationDocuments;
let invalidationCalls;
let locationInvalidationCalls;
let toastCalls;
let productLookupHandler;
let locationLookupHandler;
let mutationHandler;
let feedbackCalls;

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
    if (specifier === 'react-use') return {useCounter: require('react-use/lib/useCounter').default};
    if (specifier === 'next/link') {
        return {
            __esModule: true,
            default: ({href, children, ...props}) => React.createElement('a', {href, ...props}, children),
        };
    }
    if (specifier === '@/hooks/use-scan-feedback') return {useScanFeedback: () => (kind) => feedbackCalls.push(kind)};
    if (specifier === '@/components/ui/empty') {
        const element = (tag) => {
            const Element = ({children, ...props}) => React.createElement(tag, props, children);
            Element.displayName = tag;
            return Element;
        };
        return {
            Empty: element('div'),
            EmptyHeader: element('div'),
            EmptyMedia: element('div'),
            EmptyTitle: element('h2'),
            EmptyDescription: element('p'),
        };
    }
    if (specifier === '@apollo/client/react') {
        return {
            useApolloClient: () => apolloClient,
            useMutation: (document) => [async (options) => {
                mutationDocuments.push(document);
                mutationCalls.push(options);
                return mutationHandler(options, document);
            }],
        };
    }
    if (specifier === '@/components/page-headbar') {
        return {
            __esModule: true,
            default: ({
                          title,
                          children
                      }) => React.createElement('div', null, React.createElement('h1', null, title), children)
        };
    }
    if (specifier === '@/components/ui/button') {
        return {
            // Mirrors Base UI: a render element replaces the <button>, keeping the button's props and children.
            Button: ({children, variant, render, nativeButton, ...props}) => render
                ? React.cloneElement(render, {
                    ...props,
                    'data-variant': variant,
                    'data-native-button': String(nativeButton)
                }, children)
                : React.createElement('button', {
                    ...props,
                    'data-variant': variant,
                }, children),
        };
    }
    if (specifier === '@/components/ui/card') {
        return {
            Card: ({children}) => React.createElement('section', null, children),
            CardContent: ({children}) => React.createElement('div', null, children),
            CardHeader: ({children}) => React.createElement('header', null, children),
            CardTitle: ({children}) => React.createElement('h3', null, children),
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
                    onClick: () => onOpenChange(false),
                }, children);
            },
            AlertDialogAction: ({children, ...props}) => React.createElement('button', {
                ...props,
                type: 'button',
            }, children),
        };
    }
    if (specifier === '@/components/ui/dialog') {
        return {
            Dialog: ({open, children}) => open ? React.createElement(React.Fragment, null, children) : null,
            DialogContent: ({children}) => React.createElement('section', {role: 'dialog'}, children),
            DialogDescription: ({children}) => React.createElement('p', null, children),
            DialogFooter: ({children}) => React.createElement('div', null, children),
            DialogHeader: ({children}) => React.createElement('header', null, children),
            DialogTitle: ({children}) => React.createElement('h2', null, children),
        };
    }
    if (specifier === '@/components/ui/field') {
        return {
            Field: ({children, ...props}) => React.createElement('div', {role: 'group', ...props}, children),
            FieldError: ({children, ...props}) => React.createElement('div', props, children),
            FieldLabel: ({children, ...props}) => React.createElement('label', props, children),
        };
    }
    if (specifier === '@/lib/utils') return {cn: (...classes) => classes.filter(Boolean).join(' ')};
    if (specifier === '@/components/ui/input') {
        return {Input: (props) => React.createElement('input', props)};
    }
    if (specifier === '@/components/ui/tooltip') {
        return {
            Tooltip: ({children}) => React.createElement(React.Fragment, null, children),
            TooltipContent: ({children}) => React.createElement('div', null, children),
            TooltipTrigger: ({children}) => React.createElement(React.Fragment, null, children),
        };
    }
    if (specifier === '@/components/ui/toast') {
        return {toast: {add: (toast) => toastCalls.push(toast)}};
    }
    if (specifier === '@/components/products/product-summary-card') {
        return {
            getProductTitle: (product) => `Product ${product.id}`,
            ProductSummaryCard: ({product}) => React.createElement('article', {'data-testid': 'product-card'},
                `Product ${product.id} @ ${product.location?.name ?? 'No location'}`),
        };
    }
    if (specifier === '@/components/products/product-actions') {
        return {
            ProductActions: ({product, onLocationChanged}) => React.createElement('button', {
                type: 'button',
                onClick: () => onLocationChanged({id: '30', name: 'Shelf C'}),
            }, `Actions for ${product.id}`),
        };
    }
    if (specifier === '@/components/locations/location-summary-card') {
        return {
            getLocationTitle: (item) => item.name?.trim() || `Unnamed location (${item.id})`,
            LocationSummaryCard: ({location: item}) => React.createElement('article', {'data-testid': 'location-card'},
                `${item.name} in ${item.location?.name ?? 'no parent'}`),
        };
    }
    if (specifier === '@/components/locations/location-actions') {
        return {
            LocationActions: ({location: item, onParentChanged}) => React.createElement('button', {
                type: 'button',
                onClick: () => onParentChanged({id: '99', name: 'Vault'}),
            }, `Location actions for ${item.id}`),
        };
    }
    if (specifier === '@/components/assets/asset-summary-card') {
        return {
            AssetSummaryCard: ({asset}) => React.createElement('article', {'data-testid': 'asset-card'},
                `${asset.name} @ ${asset.location?.name ?? 'No location'}`),
        };
    }
    if (specifier === '@/components/assets/asset-actions') {
        return {
            AssetActions: ({asset, onLocationChanged}) => React.createElement('button', {
                type: 'button',
                onClick: () => onLocationChanged({id: '30', name: 'Shelf C'}),
            }, `Asset actions for ${asset.id}`),
        };
    }
    if (specifier === '@/app/assets/queries') {
        return {
            getAssetTitle: (asset) => asset.name?.trim() || `Asset ${asset.id}`,
            lookupAssetById: (...args) => {
                assetLookupCalls.push(args);
                return assetLookupHandler(...args);
            },
        };
    }
    if (specifier === '@/app/assets/change-asset-location') return {CHANGE_ASSET_LOCATION: changeAssetLocationMutation};
    if (specifier === '@/lib/apollo/asset-cache') {
        return {
            invalidateAssetCache: async (...args) => {
                assetInvalidationCalls.push(args);
                return assetInvalidationResult;
            },
        };
    }
    if (specifier === '@/app/quick-scan/queries') {
        return {
            lookupScannedProduct: (...args) => {
                productLookupCalls.push(args);
                return productLookupHandler(...args);
            },
        };
    }
    if (specifier === '@/app/locations/location-queries') {
        return {
            checkLocationParent,
            lookupLocationById: (...args) => {
                locationLookupCalls.push(args);
                return locationLookupHandler(...args);
            },
        };
    }
    if (specifier === '@/app/locations/new/queries') return {UPDATE_LOCATION_PARENT: updateLocationParentMutation};
    if (specifier === '@/app/products/change-product-location') {
        return {CHANGE_PRODUCT_LOCATION: changeProductLocationMutation};
    }
    if (specifier === '@/lib/apollo/location-cache') {
        return {invalidateLocationLists: (...args) => locationInvalidationCalls.push(args)};
    }
    if (specifier === '@/lib/apollo/product-cache') {
        return {
            invalidateProductCache: async (...args) => {
                invalidationCalls.push(args);
                return true;
            },
        };
    }
    if (specifier === '@/lib/location-slug') return {shortUrlHost: 'i.mpm.ax'};
    if (specifier === '@/lib/product-location-errors') return require('../../lib/product-location-errors.ts');
    if (specifier === '@/lib/scan-code') return require('../../lib/scan-code.ts');
    if (specifier === '@/components/scan/scan-action-bar') {
        scanActionBarModule ??= loadModule(scanActionBarCompiled, requireMock);
        return scanActionBarModule;
    }
    if (specifier === '@hugeicons/react') return {HugeiconsIcon: () => null};
    if (specifier === '@hugeicons/core-free-icons') return {};
    throw new Error(`Unexpected dependency: ${specifier}`);
};

const {QuickScan} = loadModule(compiled, requireMock);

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

function scanActions() {
    return [...screen.getByRole('list', {name: 'Scan Actions'}).querySelectorAll('li')]
        .map((item) => item.textContent);
}

describe('QuickScan', {concurrency: false}, () => {
    beforeEach(() => {
        productLookupCalls = [];
        locationLookupCalls = [];
        assetLookupCalls = [];
        assetInvalidationCalls = [];
        assetInvalidationResult = true;
        assetLookupHandler = async (_client, id) => assets[id] ?? null;
        mutationCalls = [];
        mutationDocuments = [];
        invalidationCalls = [];
        locationInvalidationCalls = [];
        toastCalls = [];
        feedbackCalls = [];
        productLookupHandler = async (_client, lookup) => ('id' in lookup && lookup.id === '2') || lookup.imei === productTwo.imei
            ? productTwo
            : productOne;
        locationLookupHandler = async (_client, id) => locations[id] ?? null;
        mutationHandler = async (options, document) => document === updateLocationParentMutation
            ? {
                data: {
                    update_archive_location_item: {
                        id: options.variables.id,
                        location: {
                            id: locations[options.variables.data.location.id].id,
                            name: locations[options.variables.data.location.id].name
                        },
                    },
                },
            }
            : document === changeAssetLocationMutation
                ? {
                    data: {
                        update_asset_item: {
                            id: options.variables.id,
                            location: {...location, slug: null, type: null}
                        }
                    }
                }
                : {data: {update_product_item: {id: '1', location: {...location, slug: null, type: null}}}};
    });

    afterEach(() => cleanup());

    describe('products', () => {
        it('looks up a product by IMEI and by product link', async () => {
            render(React.createElement(QuickScan));
            await scan(productOne.imei);
            assert.deepEqual(productLookupCalls, [[apolloClient, {imei: productOne.imei}]]);
            assert.equal(screen.getByTestId('product-card').textContent, 'Product 1 @ Shelf A');

            await scan('https://i.mpm.ax/pr/2');
            assert.deepEqual(productLookupCalls[1], [apolloClient, {id: '2'}]);
            assert.equal(screen.getByTestId('product-card').textContent, 'Product 2 @ No location');
            assert.equal(screen.getByRole('textbox').value, '');
        });

        it('shows an error when no product is found', async () => {
            productLookupHandler = async () => null;
            render(React.createElement(QuickScan));
            await scan('i.mpm.ax/pr/99');
            assert.equal(screen.getByRole('alert').textContent, 'No product was found for ID 99.');
            assert.equal(screen.queryByTestId('product-card'), null);
        });

        it('moves the shown product to a scanned location', async () => {
            render(React.createElement(QuickScan));
            await scan(productOne.imei);
            await scan('i.mpm.ax/loc/20');

            assert.deepEqual(locationLookupCalls, [[apolloClient, '20']]);
            assert.deepEqual(mutationDocuments, [changeProductLocationMutation]);
            assert.deepEqual(mutationCalls, [{variables: {id: '1', data: {location: {id: '20'}}}}]);
            assert.deepEqual(invalidationCalls, [[apolloClient, '1']]);
            assert.deepEqual(toastCalls, [{type: 'success', description: 'Product 1 moved to Shelf B.'}]);
            assert.equal(screen.getByTestId('product-card').textContent, 'Product 1 @ Shelf B');
            assert.equal(screen.queryByTestId('location-card'), null);
        });

        it('does not update the product when the scanned location is missing', async () => {
            render(React.createElement(QuickScan));
            await scan(productOne.imei);
            await scan('i.mpm.ax/loc/404');

            assert.equal(mutationCalls.length, 0);
            assert.match(screen.getByRole('alert').textContent, /No accessible location/);
            assert.equal(screen.getByTestId('product-card').textContent, 'Product 1 @ Shelf A');
        });

        it('shows product actions and applies location changes made through them', async () => {
            render(React.createElement(QuickScan));
            assert.equal(screen.queryByRole('heading', {name: 'Actions'}), null);
            await scan(productOne.imei);
            const actionsHeading = screen.getByRole('heading', {name: 'Actions'});
            assert.ok(actionsHeading.closest('section').contains(screen.getByRole('button', {name: 'Actions for 1'})));
            fireEvent.click(screen.getByRole('button', {name: 'Actions for 1'}));
            assert.equal(screen.getByTestId('product-card').textContent, 'Product 1 @ Shelf C');
        });
    });

    describe('locations', () => {
        it('opens a scanned location with its actions', async () => {
            render(React.createElement(QuickScan));
            await scan('i.mpm.ax/loc/20');

            assert.deepEqual(locationLookupCalls, [[apolloClient, '20']]);
            assert.equal(screen.getByTestId('location-card').textContent, 'Shelf B in Room 1');
            const actionsHeading = screen.getByRole('heading', {name: 'Actions'});
            assert.ok(actionsHeading.closest('section').contains(screen.getByRole('button', {name: 'Location actions for 20'})));
            assert.equal(screen.queryByTestId('product-card'), null);
        });

        it('shows an error when no location is found', async () => {
            render(React.createElement(QuickScan));
            await scan('i.mpm.ax/loc/404');
            assert.equal(screen.getByRole('alert').textContent, 'No accessible location was found for ID 404.');
            assert.equal(screen.queryByTestId('location-card'), null);
        });

        it('reports permission errors when looking up a location', async () => {
            locationLookupHandler = async () => {
                throw new Error('403 Forbidden');
            };
            render(React.createElement(QuickScan));
            await scan('i.mpm.ax/loc/20');
            assert.match(screen.getByRole('alert').textContent, /do not have permission to access that location/);
        });

        it('switches to a product scanned while a location is shown', async () => {
            render(React.createElement(QuickScan));
            await scan('i.mpm.ax/loc/20');
            await scan('i.mpm.ax/pr/2');

            assert.equal(screen.queryByTestId('location-card'), null);
            assert.equal(screen.getByTestId('product-card').textContent, 'Product 2 @ No location');
            assert.equal(mutationCalls.length, 0);
        });

        it('asks for confirmation, then sets a scanned location as the parent', async () => {
            render(React.createElement(QuickScan));
            await scan('i.mpm.ax/loc/20');
            await scan('i.mpm.ax/loc/40');

            const dialog = screen.getByRole('alertdialog');
            assert.ok(screen.getByRole('heading', {name: 'Change parent location?'}));
            assert.equal(dialog.querySelector('p').textContent, 'Move Shelf B from Room 1 into Building?');
            assert.equal(mutationCalls.length, 0);

            await clickAndFlush('Change parent');

            assert.deepEqual(mutationDocuments, [updateLocationParentMutation]);
            assert.deepEqual(mutationCalls, [{variables: {id: '20', data: {location: {id: '40'}}}}]);
            assert.deepEqual(locationInvalidationCalls, [[apolloClient]]);
            assert.deepEqual(toastCalls, [{type: 'success', description: 'Shelf B is now inside Building.'}]);
            assert.equal(screen.queryByRole('alertdialog'), null);
            assert.equal(screen.getByTestId('location-card').textContent, 'Shelf B in Building');
        });

        it('leaves the parent unchanged when the confirmation is cancelled', async () => {
            render(React.createElement(QuickScan));
            await scan('i.mpm.ax/loc/20');
            await scan('i.mpm.ax/loc/40');
            await clickAndFlush('Cancel');

            assert.equal(screen.queryByRole('alertdialog'), null);
            assert.equal(mutationCalls.length, 0);
            assert.equal(screen.getByTestId('location-card').textContent, 'Shelf B in Room 1');
        });

        it('switches to the scanned location instead when asked, without changing the parent', async () => {
            render(React.createElement(QuickScan));
            await scan('i.mpm.ax/loc/20');
            await scan('i.mpm.ax/loc/40');
            assert.equal(screen.getByRole('button', {name: 'Visit Scanned Location'}).getAttribute('data-variant'), 'outline');
            await clickAndFlush('Visit Scanned Location');

            assert.equal(screen.queryByRole('alertdialog'), null);
            assert.equal(mutationCalls.length, 0);
            assert.equal(toastCalls.length, 0);
            assert.equal(screen.getByTestId('location-card').textContent, 'Building in no parent');
            assert.ok(screen.getByRole('button', {name: 'Location actions for 40'}));
        });

        it('offers to open the scanned location when it is already the parent', async () => {
            render(React.createElement(QuickScan));
            await scan('i.mpm.ax/loc/20');
            await scan('i.mpm.ax/loc/30');

            const dialog = screen.getByRole('alertdialog');
            assert.ok(screen.getByRole('heading', {name: 'Already in this location'}));
            assert.equal(dialog.querySelector('p').textContent, 'Shelf B is already inside Room 1.');
            assert.equal(screen.queryByRole('button', {name: 'Change parent'}), null);
            assert.equal(screen.getByRole('button', {name: 'Visit Scanned Location'}).getAttribute('data-variant'), 'default');

            await clickAndFlush('Visit Scanned Location');
            assert.equal(screen.queryByRole('alertdialog'), null);
            assert.equal(mutationCalls.length, 0);
            assert.equal(screen.getByTestId('location-card').textContent, 'Room 1 in no parent');
        });

        it('lets the already-parent prompt be cancelled without changes', async () => {
            render(React.createElement(QuickScan));
            await scan('i.mpm.ax/loc/20');
            await scan('i.mpm.ax/loc/30');
            await clickAndFlush('Cancel');

            assert.equal(screen.queryByRole('alertdialog'), null);
            assert.equal(mutationCalls.length, 0);
            assert.equal(screen.getByTestId('location-card').textContent, 'Shelf B in Room 1');
        });

        it('rejects a parent that would be invalid without asking for confirmation', async () => {
            render(React.createElement(QuickScan));
            await scan('i.mpm.ax/loc/20');

            await scan('i.mpm.ax/loc/20');
            assert.equal(screen.getByRole('alert').textContent, 'A location cannot be its own parent. Choose a different location.');

            await scan('i.mpm.ax/loc/404');
            assert.match(screen.getByRole('alert').textContent, /No accessible location/);

            assert.equal(screen.queryByRole('alertdialog'), null);
            assert.equal(mutationCalls.length, 0);
        });

        it('rejects a parent that is inside the shown location', async () => {
            render(React.createElement(QuickScan));
            await scan('i.mpm.ax/loc/30');
            await scan('i.mpm.ax/loc/20');

            assert.match(screen.getByRole('alert').textContent, /already inside the location being updated/);
            assert.equal(screen.queryByRole('alertdialog'), null);
            assert.equal(mutationCalls.length, 0);
        });

        it('reports a failed parent update and keeps the current parent', async () => {
            mutationHandler = async () => {
                throw new Error('Network down');
            };
            render(React.createElement(QuickScan));
            await scan('i.mpm.ax/loc/20');
            await scan('i.mpm.ax/loc/40');
            await clickAndFlush('Change parent');

            assert.equal(screen.getByRole('alert').textContent, 'Unable to update the parent location. Check your connection and try again.');
            assert.equal(screen.queryByRole('alertdialog'), null);
            assert.equal(screen.getByTestId('location-card').textContent, 'Shelf B in Room 1');
            assert.equal(toastCalls.length, 0);
        });

        it('applies parent changes made through the location actions', async () => {
            render(React.createElement(QuickScan));
            await scan('i.mpm.ax/loc/20');
            fireEvent.click(screen.getByRole('button', {name: 'Location actions for 20'}));
            assert.equal(screen.getByTestId('location-card').textContent, 'Shelf B in Vault');
        });
    });

    it('queues scans made while a lookup is pending and handles them in order', async () => {
        const pendingLookups = [];
        productLookupHandler = async (_client, lookup) => new Promise((resolve) => {
            pendingLookups.push(() => resolve('id' in lookup && lookup.id === '2' ? productTwo : productOne));
        });
        render(React.createElement(QuickScan));
        await scan(productOne.imei);
        const input = screen.getByRole('textbox');
        assert.equal(input.disabled, false);
        assert.equal(input.getAttribute('aria-busy'), 'true');
        assert.equal(document.activeElement, input);

        // Scanned before the first lookup finishes: queued rather than dropped.
        await scan('i.mpm.ax/pr/2');
        assert.equal(input.value, '');
        assert.equal(productLookupCalls.length, 1);

        await act(async () => {
            pendingLookups.shift()();
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        assert.equal(screen.getByTestId('product-card').textContent, 'Product 1 @ Shelf A');
        assert.deepEqual(productLookupCalls[1], [apolloClient, {id: '2'}]);

        await act(async () => {
            pendingLookups.shift()();
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        assert.equal(screen.getByTestId('product-card').textContent, 'Product 2 @ No location');
        assert.equal(input.getAttribute('aria-busy'), 'false');
        assert.equal(document.activeElement, input);
    });

    it('holds queued scans until a parent change prompt is answered', async () => {
        render(React.createElement(QuickScan));
        await scan('i.mpm.ax/loc/20');
        let resolveParentLookup;
        locationLookupHandler = async (_client, id) => new Promise((resolve) => {
            resolveParentLookup = () => resolve(locations[id] ?? null);
        });
        await scan('i.mpm.ax/loc/40');
        await scan(productOne.imei);
        await act(async () => {
            resolveParentLookup();
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        assert.ok(screen.getByRole('heading', {name: 'Change parent location?'}));
        assert.equal(productLookupCalls.length, 0);

        await clickAndFlush('Cancel');
        assert.deepEqual(productLookupCalls, [[apolloClient, {imei: productOne.imei}]]);
        assert.equal(screen.getByTestId('product-card').textContent, 'Product 1 @ Shelf A');
    });

    describe('assets', () => {
        it('opens a scanned asset with its actions', async () => {
            render(React.createElement(QuickScan));
            await scan('i.mpm.ax/a/5');

            assert.deepEqual(assetLookupCalls, [[apolloClient, '5']]);
            assert.equal(screen.getByTestId('asset-card').textContent, 'Charger @ Shelf A');
            const actionsHeading = screen.getByRole('heading', {name: 'Actions'});
            assert.ok(actionsHeading.closest('section').contains(screen.getByRole('button', {name: 'Asset actions for 5'})));
            assert.equal(screen.queryByRole('dialog'), null);
        });

        it('shows an error when no asset is found', async () => {
            render(React.createElement(QuickScan));
            await scan('i.mpm.ax/a/404');
            assert.equal(screen.getByRole('alert').textContent, 'No asset was found for ID 404.');
            assert.equal(screen.queryByTestId('asset-card'), null);
        });

        it('reports permission errors when looking up an asset', async () => {
            assetLookupHandler = async () => {
                throw new Error('403 Forbidden');
            };
            render(React.createElement(QuickScan));
            await scan('i.mpm.ax/a/5');
            assert.match(screen.getByRole('alert').textContent, /do not have permission to access that asset/);
        });

        it('moves the shown asset to a scanned location', async () => {
            render(React.createElement(QuickScan));
            await scan('i.mpm.ax/a/5');
            await scan('i.mpm.ax/loc/20');

            assert.deepEqual(locationLookupCalls, [[apolloClient, '20']]);
            assert.deepEqual(mutationDocuments, [changeAssetLocationMutation]);
            assert.deepEqual(mutationCalls, [{variables: {id: '5', data: {location: {id: '20'}}}}]);
            assert.deepEqual(assetInvalidationCalls, [[apolloClient, '5']]);
            assert.deepEqual(invalidationCalls, []);
            assert.deepEqual(toastCalls, [{type: 'success', description: 'Charger moved to Shelf B.'}]);
            assert.equal(screen.getByTestId('asset-card').textContent, 'Charger @ Shelf B');
        });

        it('warns when the asset moved but the Assets list could not be refreshed', async () => {
            assetInvalidationResult = false;
            render(React.createElement(QuickScan));
            await scan('i.mpm.ax/a/5');
            await scan('i.mpm.ax/loc/20');

            assert.deepEqual(toastCalls, [{
                type: 'warning',
                description: 'Charger moved to Shelf B, but the Assets list could not be refreshed. Reload it to see the latest location.',
            }]);
            assert.equal(screen.getByTestId('asset-card').textContent, 'Charger @ Shelf B');
        });

        it('does not update the asset when the scanned location is missing', async () => {
            render(React.createElement(QuickScan));
            await scan('i.mpm.ax/a/5');
            await scan('i.mpm.ax/loc/404');

            assert.equal(mutationCalls.length, 0);
            assert.match(screen.getByRole('alert').textContent, /No accessible location/);
            assert.equal(screen.getByTestId('asset-card').textContent, 'Charger @ Shelf A');
        });

        it('reports a failed asset update in asset terms', async () => {
            mutationHandler = async () => {
                throw new Error('403 Forbidden');
            };
            render(React.createElement(QuickScan));
            await scan('i.mpm.ax/a/5');
            await scan('i.mpm.ax/loc/20');

            assert.equal(screen.getByRole('alert').textContent, 'You do not have permission to change this asset location. Contact an administrator.');
            assert.equal(screen.getByTestId('asset-card').textContent, 'Charger @ Shelf A');
            assert.equal(toastCalls.length, 0);
        });

        it('switches between assets, products and locations as they are scanned', async () => {
            render(React.createElement(QuickScan));
            await scan('i.mpm.ax/a/5');
            await scan('i.mpm.ax/a/6');
            assert.equal(screen.getByTestId('asset-card').textContent, 'Cable @ No location');

            await scan(productOne.imei);
            assert.equal(screen.queryByTestId('asset-card'), null);
            assert.equal(screen.getByTestId('product-card').textContent, 'Product 1 @ Shelf A');

            await scan('i.mpm.ax/a/5');
            assert.equal(screen.queryByTestId('product-card'), null);
            assert.equal(screen.getByTestId('asset-card').textContent, 'Charger @ Shelf A');

            fireEvent.click(screen.getByRole('button', {name: 'Clear'}));
            await scan('i.mpm.ax/loc/20');
            await scan('i.mpm.ax/a/6');
            assert.equal(screen.queryByTestId('location-card'), null);
            assert.equal(screen.getByTestId('asset-card').textContent, 'Cable @ No location');
            assert.equal(mutationCalls.length, 0);
        });

        it('applies location changes made through the asset actions', async () => {
            render(React.createElement(QuickScan));
            await scan('i.mpm.ax/a/5');
            fireEvent.click(screen.getByRole('button', {name: 'Asset actions for 5'}));
            assert.equal(screen.getByTestId('asset-card').textContent, 'Charger @ Shelf C');
        });
    });

    it('shows a ready state with the hint until something is scanned', async () => {
        render(React.createElement(QuickScan));
        const hint = 'Scan a product, location or asset label, or an IMEI, below to see its details.';
        assert.ok(screen.getByRole('heading', {name: 'Quick Scan'}));
        assert.ok(screen.getByRole('heading', {name: 'Ready to scan'}));
        assert.ok(screen.getByText(hint));
        assert.equal(screen.queryByRole('button', {name: 'Clear'}), null);
        assert.equal(document.querySelector('main'), null, 'the layout already provides the main landmark');

        await scan(productOne.imei);
        assert.equal(screen.queryByText(hint), null);
        assert.ok(screen.getByRole('heading', {name: 'Quick Scan'}));
        assert.ok(screen.getByRole('button', {name: 'Clear'}));

        fireEvent.click(screen.getByRole('button', {name: 'Clear'}));
        assert.ok(screen.getByText(hint));
    });

    it('links to the full page for what is shown', async () => {
        render(React.createElement(QuickScan));
        await scan(productOne.imei);
        assert.equal(screen.getByRole('link', {name: 'Open Page'}).getAttribute('href'), '/product/1');
        await scan('i.mpm.ax/a/5');
        assert.equal(screen.getByRole('link', {name: 'Open Page'}).getAttribute('href'), '/asset/5');
        await scan('i.mpm.ax/pr/2');
        fireEvent.click(screen.getByRole('button', {name: 'Clear'}));
        await scan('i.mpm.ax/loc/20');
        assert.equal(screen.getByRole('link', {name: 'Open Page'}).getAttribute('href'), '/location/20');
    });

    it('gives feedback for each scan: success, a prompt, or a failure', async () => {
        render(React.createElement(QuickScan));
        await scan(productOne.imei);
        await scan('i.mpm.ax/loc/20');
        assert.deepEqual(feedbackCalls, ['success', 'success'], 'a lookup, then a move');

        await scan('i.mpm.ax/foo/1');
        assert.deepEqual(feedbackCalls.at(-1), 'error', 'an unreadable code');

        locationLookupHandler = async () => null;
        await scan('i.mpm.ax/loc/99');
        assert.deepEqual(feedbackCalls.at(-1), 'error', 'a missing location');

        locationLookupHandler = async (_client, id) => locations[id] ?? null;
        fireEvent.click(screen.getByRole('button', {name: 'Clear'}));
        await scan('i.mpm.ax/loc/20');
        await scan('i.mpm.ax/loc/40');
        assert.deepEqual(feedbackCalls.slice(-2), ['success', 'warning'], 'a parent change asks for confirmation');
    });

    it('replays the result entrance for each new scan, not for changes to what is shown', async () => {
        render(React.createElement(QuickScan));
        await scan(productOne.imei);
        const first = screen.getByRole('region', {name: 'Scan result'});
        assert.match(first.className, /animate-in/);
        assert.match(first.className, /motion-reduce:animate-none/);

        fireEvent.click(screen.getByRole('button', {name: 'Actions for 1'}));
        assert.equal(screen.getByRole('region', {name: 'Scan result'}), first);

        await scan(productOne.imei);
        assert.notEqual(screen.getByRole('region', {name: 'Scan result'}), first);
    });

    it('marks the result busy and dims it while the next scan is looked up', async () => {
        render(React.createElement(QuickScan));
        await scan(productOne.imei);
        let finishLookup;
        productLookupHandler = () => new Promise((resolve) => {
            finishLookup = () => resolve(productTwo);
        });

        await scan(productTwo.imei);
        const result = screen.getByRole('region', {name: 'Scan result'});
        assert.equal(result.getAttribute('aria-busy'), 'true');
        assert.match(result.className, /opacity-60/);

        await act(async () => finishLookup());
        assert.equal(screen.getByRole('region', {name: 'Scan result'}).getAttribute('aria-busy'), 'false');
    });

    it('rejects unrecognised short links and clears the input', async () => {
        render(React.createElement(QuickScan));
        await scan('i.mpm.ax/foo/1');
        assert.match(screen.getByRole('alert').textContent, /Unrecognised i\.mpm\.ax code/);
        assert.equal(screen.getByRole('textbox').value, '');
        assert.equal(productLookupCalls.length, 0);
    });

    it('lists the scan actions available for what is shown', async () => {
        render(React.createElement(QuickScan));
        assert.deepEqual(scanActions(), [
            'Product ID or IMEI → : Look up product',
            'Location → : Open location',
            'Asset → : Look up asset',
        ]);

        await scan(productOne.imei);
        assert.deepEqual(scanActions(), [
            'Product ID or IMEI → : Look up another product',
            'Location → : Move this product here',
            'Asset → : Switch to asset',
        ]);

        await scan('i.mpm.ax/a/5');
        assert.deepEqual(scanActions(), [
            'Product ID or IMEI → : Switch to product',
            'Location → : Move this asset here',
            'Asset → : Look up another asset',
        ]);

        fireEvent.click(screen.getByRole('button', {name: 'Clear'}));
        await scan('i.mpm.ax/loc/20');
        assert.deepEqual(scanActions(), [
            'Product ID or IMEI → : Switch to product',
            'Location → : Set as parent of this location',
            'Asset → : Switch to asset',
        ]);
        const items = screen.getByRole('list', {name: 'Scan Actions'}).querySelectorAll('li');
        assert.ok([...items].every((item) => !item.className.includes('opacity-60')));
    });

    it('clears the shown product, asset or location', async () => {
        render(React.createElement(QuickScan));
        await scan(productOne.imei);
        fireEvent.click(screen.getByRole('button', {name: 'Clear'}));
        assert.equal(screen.queryByTestId('product-card'), null);
        assert.equal(screen.getByText('Scan a label or IMEI').tagName, 'LABEL');

        await scan('i.mpm.ax/loc/20');
        fireEvent.click(screen.getByRole('button', {name: 'Clear'}));
        assert.equal(screen.queryByTestId('location-card'), null);

        await scan('i.mpm.ax/a/5');
        fireEvent.click(screen.getByRole('button', {name: 'Clear'}));
        assert.equal(screen.queryByTestId('asset-card'), null);
    });
});
