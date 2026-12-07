import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, describe, it} from 'node:test';
import typescript from 'typescript';
import {ApolloClient, ApolloLink, gql, InMemoryCache, Observable} from '@apollo/client';

const require = createRequire(import.meta.url);
const React = require('react');
const LOCATION_LIST_QUERY = gql`
    query QueryLocations($limit: Int, $page: Int, $search: String, $filter: JSON, $sort: [String]) {
        archive_location(limit: $limit, page: $page, search: $search, filter: $filter, sort: $sort) {
            id
            status
            slug
            name
            description
            type
            geo
            location {
                id
                name
            }
        }
        archive_location_aggregated(search: $search, filter: $filter) {
            count {
                id
            }
        }
    }
`;
const source = await readFile(new URL('./location-tree.tsx', import.meta.url), 'utf8');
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
const clipboardWrites = [];
Object.defineProperty(dom.window.navigator, 'clipboard', {
    value: {writeText: async (value) => clipboardWrites.push(value)},
    configurable: true,
});

const {act, cleanup, fireEvent, render, screen, waitFor} = await import('@testing-library/react');
const locationCache = require('../../lib/apollo/location-cache.ts');
let currentClient;
const actionToasts = [];

const MockButton = (props) => {
    const {children, ...buttonProps} = props;
    delete buttonProps.className;
    delete buttonProps.size;
    delete buttonProps.variant;
    return React.createElement('button', buttonProps, children);
};
const MockBadge = ({children, ...props}) => React.createElement('span', props, children);
const MockEmpty = ({children, ...props}) => React.createElement('div', {'data-slot': 'empty', ...props}, children);
const MockEmptyHeader = ({children, ...props}) => React.createElement('div', props, children);
const MockEmptyTitle = ({children, ...props}) => React.createElement('div', props, children);
const MockEmptyDescription = ({children, ...props}) => React.createElement('p', props, children);
const MockAlert = (props) => {
    const {children, ...alertProps} = props;
    delete alertProps.variant;
    return React.createElement('div', {role: 'alert', ...alertProps}, children);
};
const MockSkeleton = (props) => React.createElement('div', {'data-slot': 'skeleton', ...props});
const MockSpinner = (props) => React.createElement('span', {role: 'status', 'aria-label': 'Loading', ...props});
const MockLink = ({href, children, ...props}) => React.createElement('a', {href, ...props}, children);
MockLink.displayName = 'MockLink';

const columnsSource = await readFile(new URL('./columns.tsx', import.meta.url), 'utf8');
const compiledColumns = typescript.transpileModule(columnsSource, {
    compilerOptions: {
        esModuleInterop: true,
        jsx: typescript.JsxEmit.ReactJSX,
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020,
    },
}).outputText;
const columnsModule = {exports: {}};
new Function('require', 'module', 'exports', compiledColumns)(
    (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier === '@/components/locations/location-summary-card') {
            return {getLocationTitle: (item) => item.name?.trim() || `Unnamed location (${item.id})`};
        }
        if (specifier === '@/lib/link-style') return require('../../lib/link-style.ts');
        if (specifier === 'next/link') return MockLink;
        if (specifier === '@tanstack/react-table') {
            return {
                createColumnHelper: () => ({
                    accessor: (_accessor, options) => options,
                    columns: (columns) => columns,
                }),
            };
        }
        if (specifier === '@/components/data-table-column-header') return {DataTableColumnHeader: () => null};
        if (specifier === '@/components/ui/badge') return {Badge: MockBadge};
        if (specifier === '@/components/status-badge') {
            return {StatusBadge: ({status, label}) => React.createElement(MockBadge, null, label ?? status)};
        }
        if (specifier === './location-status') return require('./location-status.ts');
        if (specifier === '@/lib/location-type') return require('../../lib/location-type.ts');
        if (specifier === '@/lib/location-slug') return {location_slug: 'short.example/loc/'};
        if (specifier === '@/components/ui/checkbox') return {Checkbox: (props) => React.createElement('input', {type: 'checkbox', ...props})};
        if (specifier === '@/components/locations/change-location-parent-dialog') return {ChangeLocationParentDialog: () => null};
        if (specifier === '@/hooks/use-printer') return {
            usePrinter: () => ({
                isConnected: false,
                printLabel: async () => true
            })
        };
        if (specifier === '@/components/ui/toast') {
            return {toast: {add: (toast) => actionToasts.push(toast)}};
        }
        if (specifier === '@/lib/printer/label-templates') {
            return {locationLabelTemplate: {displayName: (location) => location.name}};
        }
        if (specifier === '@/components/ui/dropdown-menu') {
            return {
                DropdownMenu: ({children}) => React.createElement(React.Fragment, null, children),
                DropdownMenuContent: ({children}) => React.createElement('div', null, children),
                DropdownMenuGroup: ({children}) => React.createElement('div', null, children),
                DropdownMenuItem: ({children, onClick}) => React.createElement('button', {onClick}, children),
                DropdownMenuLabel: ({children}) => React.createElement('div', null, children),
                DropdownMenuTrigger: ({render}) => render,
            };
        }
        if (specifier === '@/components/ui/button') return {Button: MockButton};
        if (specifier === '@hugeicons/react') {
            return {HugeiconsIcon: ({icon}) => React.createElement('span', {'data-icon': icon.name})};
        }
        if (specifier === '@hugeicons/core-free-icons') {
            return {
                ClipboardCopy: {name: 'copy'},
                Location02Icon: {name: 'location'},
                MoreHorizontalIcon: {name: 'more'},
                PrinterIcon: {name: 'printer'},
            };
        }
        if (specifier === '@/components/printer/label-preview-dialog') return {LabelPreviewDialog: () => null};
        if (specifier === '@/lib/env') return {appShortUrl: 'https://short.example/'};
        if (specifier === '@/lib/clipboard') return require('../../lib/clipboard.ts');
        if (specifier === '@/lib/printer/quick-print') return require('../../lib/printer/quick-print.ts');
        throw new Error(`Unexpected location columns dependency: ${specifier}`);
    },
    columnsModule,
    columnsModule.exports,
);

const componentModule = {exports: {}};

new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier === '@/components/locations/location-summary-card') {
            return {getLocationTitle: (item) => item.name?.trim() || `Unnamed location (${item.id})`};
        }
        if (specifier === '@/lib/link-style') return require('../../lib/link-style.ts');
        if (specifier === '@apollo/client/react') return {useApolloClient: () => currentClient};
        if (specifier === './location-queries') {
            return {
                LOCATION_LIST_QUERY,
                buildLocationFilterVariables(parentId) {
                    return parentId
                        ? {location: {id: {_eq: parentId}}}
                        : {location: {id: {_null: true}}};
                },
            };
        }
        if (specifier === './columns') return columnsModule.exports;
        if (specifier === '@/components/ui/alert') {
            return {
                Alert: MockAlert,
                AlertDescription: MockEmptyDescription,
                AlertTitle: MockEmptyTitle,
            };
        }
        if (specifier === '@/components/status-badge') {
            return {
                StatusBadge: ({
                                  status,
                                  label
                              }) => React.createElement(MockBadge, {'data-status': status}, label ?? status)
            };
        }
        if (specifier === './location-status') return require('./location-status.ts');
        if (specifier === '@/components/ui/button') return {Button: MockButton};
        if (specifier === '@/components/ui/empty') {
            return {
                Empty: MockEmpty,
                EmptyDescription: MockEmptyDescription,
                EmptyHeader: MockEmptyHeader,
                EmptyTitle: MockEmptyTitle,
            };
        }
        if (specifier === '@/components/ui/skeleton') return {Skeleton: MockSkeleton};
        if (specifier === '@/components/ui/spinner') return {Spinner: MockSpinner};
        if (specifier === 'next/link') return MockLink;
        if (specifier === '@/lib/apollo/location-cache') return locationCache;
        throw new Error(`Unexpected location tree dependency: ${specifier}`);
    },
    componentModule,
    componentModule.exports,
);

const {LocationTree} = componentModule.exports;
const clients = [];

function createLocation(id, name = id) {
    return {
        __typename: 'archive_location',
        id,
        status: 'published',
        slug: null,
        name,
        description: null,
        type: null,
        geo: null,
        location: null,
    };
}

function createClient(resolveRequest) {
    const requests = [];
    const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new ApolloLink((operation) => new Observable((observer) => {
            const variables = operation.variables;
            requests.push(variables);
            Promise.resolve()
                .then(() => resolveRequest(variables))
                .then(({rows, total}) => {
                    observer.next({
                        data: {
                            archive_location: rows,
                            archive_location_aggregated: [{
                                __typename: 'archive_location_aggregated',
                                count: {__typename: 'count', id: total},
                            }],
                        },
                    });
                    observer.complete();
                }, (error) => observer.error(error));
        })),
    });
    clients.push(client);
    currentClient = client;
    return {client, requests};
}

function isRootRequest(variables) {
    return variables.filter.location.id._null === true;
}

function branchId(variables) {
    return variables.filter.location.id._eq;
}

afterEach(() => {
    cleanup();
    clients.splice(0).forEach((client) => client.stop());
    clipboardWrites.length = 0;
    actionToasts.length = 0;
    currentClient = undefined;
});

describe('location tree branch loading', () => {
    it('loads roots and expanded branches in independent stable pages without duplicate rows', async () => {
        const rootRows = [createLocation('parent', 'Parent')];
        for (let index = 1; index < 20; index += 1) {
            rootRows.push(createLocation(`root-${index}`, `Root ${String(index).padStart(2, '0')}`));
        }
        const childRows = Array.from({length: 20}, (_, index) =>
            createLocation(`child-${index + 1}`, `Child ${String(index + 1).padStart(2, '0')}`));

        const {requests} = createClient((variables) => {
            if (isRootRequest(variables)) {
                if (variables.page === 1) return {rows: [...rootRows].reverse(), total: 21};
                return {rows: [rootRows[19], createLocation('root-20', 'Zulu root')], total: 21};
            }
            if (branchId(variables) === 'parent') {
                if (variables.page === 1) return {rows: [...childRows].reverse(), total: 21};
                return {rows: [childRows[19], createLocation('child-21', 'Zulu child')], total: 21};
            }
            throw new Error(`Unexpected parent: ${branchId(variables)}`);
        });

        render(React.createElement(LocationTree));
        await screen.findByRole('link', {name: 'Parent'});
        assert.equal(screen.getByRole('link', {name: 'Parent'}).getAttribute('href'), '/location/parent');
        assert.equal(requests.length, 1, 'child locations are not requested before expansion');
        assert.deepEqual(requests[0], {
            limit: 20,
            page: 1,
            filter: {location: {id: {_null: true}}},
            sort: ['name', 'id'],
        });

        const disclosure = screen.getByRole('button', {name: 'Expand Parent'});
        disclosure.focus();
        assert.equal(document.activeElement, disclosure, 'disclosure is keyboard focusable');
        fireEvent.click(disclosure);
        await screen.findByRole('link', {name: 'Child 01'});
        assert.deepEqual(requests[1].filter, {location: {id: {_eq: 'parent'}}});
        assert.equal(requests[1].page, 1);
        assert.equal(requests[1].limit, 20);
        assert.deepEqual(requests[1].sort, ['name', 'id']);
        assert.equal(screen.getAllByRole('link', {name: 'Child 20'}).length, 1);

        fireEvent.click(screen.getByRole('button', {name: 'Load more locations within root locations'}));
        await screen.findByRole('link', {name: 'Zulu root'});
        fireEvent.click(screen.getByRole('button', {name: 'Load more locations within Parent'}));
        await screen.findByRole('link', {name: 'Zulu child'});

        assert.equal(requests.length, 4);
        assert.deepEqual(requests.slice(2).map((request) => [request.page, request.filter.location.id]), [
            [2, {_null: true}],
            [2, {_eq: 'parent'}],
        ]);
        assert.equal(screen.getAllByRole('link', {name: 'Root 19'}).length, 1);
        assert.equal(screen.getAllByRole('link', {name: 'Child 20'}).length, 1);
        const visibleChildren = screen.getAllByRole('link').map((link) => link.textContent);
        assert.deepEqual(visibleChildren.filter((name) => name?.startsWith('Child ')), [
            ...Array.from({length: 20}, (_, index) => `Child ${String(index + 1).padStart(2, '0')}`),
        ]);
        assert.ok(visibleChildren.includes('Zulu child'));
        assert.deepEqual(visibleChildren.filter((name) => name?.startsWith('Root ') || name === 'Zulu root'), [
            ...Array.from({length: 19}, (_, index) => `Root ${String(index + 1).padStart(2, '0')}`),
            'Zulu root',
        ]);
    });

    it('shows request errors for retry and distinguishes empty branches from failures', async () => {
        let rootAttempts = 0;
        const {requests} = createClient((variables) => {
            if (isRootRequest(variables)) {
                rootAttempts += 1;
                if (rootAttempts === 1) throw new Error('Network unavailable');
                return {rows: [createLocation('empty-parent', 'Empty parent')], total: 1};
            }
            return {rows: [], total: 0};
        });

        render(React.createElement(LocationTree));
        await screen.findByRole('alert');
        assert.match(screen.getByRole('alert').textContent, /Network unavailable/);
        fireEvent.click(screen.getByRole('button', {name: 'Retry'}));
        await screen.findByRole('link', {name: 'Empty parent'});
        assert.equal(requests.length, 2);

        const disclosure = screen.getByRole('button', {name: 'Expand Empty parent'});
        disclosure.focus();
        fireEvent.click(disclosure);
        await screen.findByText('No contained locations');
        assert.equal(requests.length, 3);

        const collapse = screen.getByRole('button', {name: 'Collapse Empty parent'});
        assert.equal(collapse, disclosure, 'the disclosure stays mounted when its branch is empty');
        assert.equal(document.activeElement, disclosure, 'keyboard focus is not dropped to the document body');
        assert.equal(collapse.getAttribute('aria-expanded'), 'true');
        const emptyRegion = document.getElementById(collapse.getAttribute('aria-controls'));
        assert.ok(emptyRegion?.textContent?.includes('No contained locations'));

        fireEvent.click(collapse);
        assert.equal(disclosure.getAttribute('aria-expanded'), 'false');
        assert.equal(emptyRegion.hidden, true);
        assert.equal(requests.length, 3, 'collapsing and expanding an empty branch reuses its loaded page');
    });

    it('announces initial root loading with a skeleton until the request resolves', async () => {
        let resolveRequest;
        createClient(() => new Promise((resolve) => {
            resolveRequest = resolve;
        }));

        render(React.createElement(LocationTree));
        const loadingStatus = await screen.findByRole('status', {name: 'Loading root locations'});
        assert.ok(loadingStatus.querySelector('[data-slot="skeleton"]'));

        resolveRequest({rows: [createLocation('loaded-root', 'Loaded root')], total: 1});
        await screen.findByRole('link', {name: 'Loaded root'});
    });

    it('shows a disabled spinner while loading another page', async () => {
        const firstPage = Array.from({length: 20}, (_, index) =>
            createLocation(`pending-${index}`, `Pending ${String(index).padStart(2, '0')}`));
        let resolveNextPage;
        const {requests} = createClient((variables) => {
            if (variables.page === 1) return {rows: firstPage, total: 21};
            return new Promise((resolve) => {
                resolveNextPage = resolve;
            });
        });

        render(React.createElement(LocationTree));
        await screen.findByRole('link', {name: 'Pending 00'});
        fireEvent.click(screen.getByRole('button', {name: 'Load more locations within root locations'}));

        const pendingButton = await screen.findByRole('button', {name: /Loading locations within root locations/});
        assert.equal(pendingButton.disabled, true);
        assert.equal(pendingButton.querySelector('[data-icon="inline-start"]')?.getAttribute('role'), 'status');
        assert.equal(requests.length, 2);

        resolveNextPage({rows: [createLocation('pending-last', 'Pending last')], total: 21});
        await screen.findByRole('link', {name: 'Pending last'});
    });

    it('uses an accessible fallback label and detail link for unnamed locations', async () => {
        createClient(() => ({rows: [createLocation('unnamed-location', null)], total: 1}));

        render(React.createElement(LocationTree));
        const locationLink = await screen.findByRole('link', {name: 'Unnamed location'});
        assert.equal(locationLink.getAttribute('href'), '/location/unnamed-location');
        assert.ok(screen.getByRole('button', {name: 'Expand Unnamed location'}));
    });

    it('reuses the existing location copy and print actions', async () => {
        createClient(() => ({rows: [createLocation('action-location', 'Action location')], total: 1}));

        render(React.createElement(LocationTree));
        await screen.findByRole('link', {name: 'Action location'});

        fireEvent.click(screen.getByRole('button', {name: 'Copy URI'}));
        assert.deepEqual(clipboardWrites, ['short.example/loc/action-location']);

        fireEvent.click(screen.getByRole('button', {name: 'Quick Tag (print 1 label)'}));
        assert.equal(actionToasts.at(-1)?.description, 'Printer is not connected. Connect one in printer settings.');
        assert.equal(screen.getByText('Active').dataset.status, 'published', 'the status badge, with the location label, is rendered beside the row actions');
    });

    it('stops recursive expansion when a branch repeats an ancestor ID', async () => {
        const {requests} = createClient((variables) => {
            if (isRootRequest(variables)) return {rows: [createLocation('repeat', 'Repeated')], total: 1};
            return {rows: [createLocation('repeat', 'Repeated again')], total: 1};
        });

        render(React.createElement(LocationTree));
        await screen.findByRole('link', {name: 'Repeated'});
        fireEvent.click(screen.getByRole('button', {name: 'Expand Repeated'}));
        await screen.findByText('Repeated location detected; expansion stopped.');

        assert.equal(requests.length, 2);
        assert.equal(screen.getByRole('link', {name: 'Repeated again'}).getAttribute('href'), '/location/repeat');
        assert.equal(screen.queryByRole('button', {name: 'Expand Repeated again'}), null);
    });

    it('activates root loading on tree selection and preserves multiple expanded branches', async () => {
        const {requests} = createClient((variables) => {
            if (isRootRequest(variables)) {
                return {
                    rows: [
                        createLocation('parent-a', 'Parent A'),
                        createLocation('parent-b', 'Parent B'),
                    ],
                    total: 2,
                };
            }
            const parent = branchId(variables);
            return {rows: [createLocation(`child-of-${parent}`, `Child of ${parent}`)], total: 1};
        });

        const {rerender} = render(React.createElement(LocationTree, {active: false}));
        assert.equal(requests.length, 0, 'root queries are skipped before tree mode is selected');

        rerender(React.createElement(LocationTree, {active: true}));
        await screen.findByRole('link', {name: 'Parent A'});
        await screen.findByRole('link', {name: 'Parent B'});
        fireEvent.click(screen.getByRole('button', {name: 'Expand Parent A'}));
        await screen.findByRole('link', {name: 'Child of parent-a'});
        fireEvent.click(screen.getByRole('button', {name: 'Expand Parent B'}));
        await screen.findByRole('link', {name: 'Child of parent-b'});

        fireEvent.click(screen.getByRole('button', {name: 'Collapse Parent A'}));
        assert.equal(screen.queryByRole('link', {name: 'Child of parent-a'}), null);
        fireEvent.click(screen.getByRole('button', {name: 'Expand Parent A'}));
        assert.ok(screen.getByRole('link', {name: 'Child of parent-a'}));
        assert.ok(screen.getByRole('link', {name: 'Child of parent-b'}));
        assert.equal(requests.length, 3, 'reopening a branch reuses its loaded page');
    });

    it('reloads roots and expanded branches after location lists are invalidated', async () => {
        let moved = false;
        const {client, requests} = createClient((variables) => {
            if (isRootRequest(variables)) {
                return {
                    rows: [
                        createLocation('parent-a', 'Parent A'),
                        createLocation('parent-b', 'Parent B'),
                        createLocation('parent-c', 'Parent C'),
                    ],
                    total: 3,
                };
            }
            const parent = branchId(variables);
            if (parent === 'parent-a') {
                return moved ? {rows: [], total: 0} : {rows: [createLocation('mover', 'Mover')], total: 1};
            }
            if (parent === 'parent-b') {
                return moved ? {rows: [createLocation('mover', 'Mover')], total: 1} : {rows: [], total: 0};
            }
            return {rows: [createLocation('child-of-c', 'Child of C')], total: 1};
        });

        render(React.createElement(LocationTree));
        await screen.findByRole('link', {name: 'Parent A'});
        fireEvent.click(screen.getByRole('button', {name: 'Expand Parent A'}));
        await screen.findByRole('link', {name: 'Mover'});
        fireEvent.click(screen.getByRole('button', {name: 'Expand Parent B'}));
        await waitFor(() => assert.equal(screen.getAllByText('No contained locations').length, 1));
        fireEvent.click(screen.getByRole('button', {name: 'Expand Parent C'}));
        await screen.findByRole('link', {name: 'Child of C'});
        fireEvent.click(screen.getByRole('button', {name: 'Collapse Parent C'}));
        assert.equal(requests.length, 4);

        moved = true;
        act(() => locationCache.invalidateLocationLists(client));

        await waitFor(() => {
            const moverParent = screen.getByRole('link', {name: 'Mover'}).closest('ul');
            assert.equal(moverParent?.id, 'location-tree-parent-b');
        });
        assert.equal(screen.getAllByRole('link', {name: 'Mover'}).length, 1);
        assert.equal(screen.getByRole('button', {name: 'Collapse Parent A'}).getAttribute('aria-expanded'), 'true');
        assert.equal(screen.getByRole('button', {name: 'Collapse Parent B'}).getAttribute('aria-expanded'), 'true');
        assert.deepEqual(
            requests.slice(4).map((request) => request.filter.location.id).sort((a, b) =>
                JSON.stringify(a).localeCompare(JSON.stringify(b))),
            [{_eq: 'parent-a'}, {_eq: 'parent-b'}, {_null: true}],
            'roots and expanded branches reload; collapsed branches wait until reopened',
        );

        fireEvent.click(screen.getByRole('button', {name: 'Expand Parent C'}));
        await screen.findByRole('link', {name: 'Child of C'});
        assert.equal(requests.length, 8);
    });

    it('does not query on invalidation before the tree has been shown', async () => {
        const {client, requests} = createClient(() => ({rows: [createLocation('root', 'Root')], total: 1}));

        const {rerender} = render(React.createElement(LocationTree, {active: false}));
        act(() => locationCache.invalidateLocationLists(client));
        assert.equal(requests.length, 0);

        rerender(React.createElement(LocationTree, {active: true}));
        await screen.findByRole('link', {name: 'Root'});
        assert.equal(requests.length, 1);
    });
});
