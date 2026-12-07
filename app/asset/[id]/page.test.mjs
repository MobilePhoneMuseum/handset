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
const ASSET_BY_ID = {name: 'asset-by-id'};
const assetLabelTemplate = {displayName: (item) => item.name || item.id};
const queryCalls = [];
const printLabelCalls = [];
const toastMessages = [];
const copiedText = [];
let assetId = 'asset-1';
let assetResponse;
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
        if (specifier === 'next/navigation') return {useParams: () => ({id: assetId})};
        if (specifier === '@apollo/client/react') {
            return {
                useQuery: (query, options) => {
                    queryCalls.push({query, options});
                    if (query === ASSET_BY_ID) return assetResponse;
                    throw new Error('Unexpected query');
                },
            };
        }
        if (specifier === '@/app/assets/queries') {
            return {ASSET_BY_ID, getAssetTitle: (asset) => asset.name || `Asset ${asset.id}`};
        }
        if (specifier === '@/components/assets/asset-summary-card') {
            return {
                AssetSummaryCard: (props) => {
                    summaryProps = props;
                    return React.createElement('section', {'aria-label': 'Asset summary'});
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
        if (specifier === '@/components/assets/change-asset-location-dialog') {
            return {
                ChangeAssetLocationDialog: (props) => props.open
                    ? React.createElement('section', {
                        role: 'dialog',
                        'aria-label': 'Change Location Dialog',
                        'data-asset-id': props.assetId,
                        'data-location-id': props.currentLocation?.id ?? '',
                    })
                    : null,
            };
        }
        if (specifier === '@/lib/location-slug') return {asset_slug: 'i.mpm.ax/a/'};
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
        if (specifier === '@/lib/printer/label-templates') return {assetLabelTemplate};
        if (specifier === '@/components/printer/label-preview-dialog') {
            return {
                LabelPreviewDialog: (props) => {
                    previewProps = props;
                    return props.open
                        ? React.createElement('section', {role: 'dialog', 'aria-label': 'Asset Label Preview'})
                        : null;
                },
            };
        }
        if (specifier === '@/lib/clipboard') {
            return {
                copyToClipboard: async (text) => {
                    copiedText.push(text);
                },
            };
        }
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
        throw new Error(`Unexpected asset page dependency: ${specifier}`);
    },
    pageModule,
    pageModule.exports,
);

const {default: AssetPage} = pageModule.exports;

function setLoadedResponse() {
    assetResponse = {
        data: {
            asset_by_id: {
                id: assetId,
                name: 'Lighting kit',
                type: 'Display',
                serial: 'SN-1',
                description: null,
                lifecycle: 'stored',
                is_museum_article: false,
                location: {id: 'location-1', name: 'Storage Room', slug: null, type: null},
                product: null,
                reference_photo: null,
            },
        },
        loading: false,
        error: null,
    };
}

afterEach(() => {
    cleanup();
    queryCalls.length = 0;
    printLabelCalls.length = 0;
    toastMessages.length = 0;
    copiedText.length = 0;
    printerConnected = true;
    previewProps = undefined;
    summaryProps = undefined;
    assetId = 'asset-1';
    setLoadedResponse();
});

setLoadedResponse();

describe('Asset detail page', () => {
    it('queries the asset by route id and renders its summary', () => {
        render(React.createElement(AssetPage));

        assert.deepEqual(queryCalls.at(-1).options.variables, {id: 'asset-1'});
        assert.ok(screen.getByRole('region', {name: 'Asset summary'}));
        assert.strictEqual(summaryProps.asset, assetResponse.data.asset_by_id);
        assert.equal(screen.getByRole('heading', {level: 1}).textContent, 'Asset - Lighting kit');
        assert.equal(screen.getByRole('link', {name: 'Assets'}).getAttribute('href'), '/assets');
    });

    it('does not show Actions until an asset is loaded', () => {
        assetResponse = {data: undefined, loading: true, error: null};
        const view = render(React.createElement(AssetPage));
        assert.equal(screen.queryByRole('button', {name: 'Actions...'}), null);
        assert.ok(screen.getByRole('status'));

        assetResponse = {data: {asset_by_id: null}, loading: false, error: null};
        view.rerender(React.createElement(AssetPage));
        assert.equal(screen.queryByRole('button', {name: 'Actions...'}), null);
        assert.match(screen.getByRole('alert').textContent, /missing or you do not have permission/);
    });

    it('reports query errors', () => {
        assetResponse = {data: undefined, loading: false, error: new Error('Network unavailable')};

        render(React.createElement(AssetPage));

        assert.match(screen.getByRole('alert').textContent, /Unable to load this asset: Network unavailable/);
        assert.equal(screen.queryByRole('region', {name: 'Asset summary'}), null);
    });

    it('copies the asset URI', async () => {
        render(React.createElement(AssetPage));

        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Copy URI'}));
        });

        assert.deepEqual(copiedText, ['i.mpm.ax/a/asset-1']);
    });

    it('opens the change location dialog from the Actions menu', () => {
        render(React.createElement(AssetPage));

        fireEvent.click(screen.getByRole('button', {name: 'Location'}));

        const dialog = screen.getByRole('dialog', {name: 'Change Location Dialog'});
        assert.equal(dialog.getAttribute('data-asset-id'), 'asset-1');
        assert.equal(dialog.getAttribute('data-location-id'), 'location-1');
    });

    it('prints two asset labels from the Quick Tag action', async () => {
        const asset = assetResponse.data.asset_by_id;
        render(React.createElement(AssetPage));

        await act(async () => {
            fireEvent.click(screen.getByRole('button', {name: 'Quick Tag (print 2 labels)'}));
            await Promise.resolve();
        });

        assert.deepEqual(printLabelCalls, [[asset, assetLabelTemplate, {copies: 2}]]);
    });

    it('opens the label preview with the loaded asset and template', () => {
        const asset = assetResponse.data.asset_by_id;
        render(React.createElement(AssetPage));

        fireEvent.click(screen.getByRole('button', {name: 'Preview & Print...'}));

        assert.strictEqual(previewProps.item, asset);
        assert.strictEqual(previewProps.template, assetLabelTemplate);
        assert.ok(screen.getByRole('dialog', {name: 'Asset Label Preview'}));
    });
});
