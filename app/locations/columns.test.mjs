import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, test} from 'node:test';
import typescript from 'typescript';
import * as locationTypes from '../../lib/location-type.ts';

const dom = new JSDOM('<!doctype html><html><body></body></html>', {url: 'http://localhost'});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.MutationObserver = dom.window.MutationObserver;
Object.defineProperty(globalThis, 'navigator', {value: dom.window.navigator, configurable: true});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const require = createRequire(import.meta.url);
const React = require('react');
const {cleanup, fireEvent, render, screen} = await import('@testing-library/react');
const source = await readFile(new URL('./columns.tsx', import.meta.url), 'utf8');
const compiled = typescript.transpileModule(source, {
    compilerOptions: {
        esModuleInterop: true,
        jsx: typescript.JsxEmit.ReactJSX,
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020,
    },
}).outputText;

const columnHelper = {
    columns: (columns) => columns,
    accessor: (accessor, options) => ({accessor, ...options}),
    display: (options) => options,
};
const columnsModule = {exports: {}};
new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier === '@/components/locations/location-summary-card') {
            return {getLocationTitle: (item) => item.name?.trim() || `Unnamed location (${item.id})`};
        }
        if (specifier === '@/lib/link-style') return require('../../lib/link-style.ts');
        if (specifier === 'next/link') return () => null;
        if (specifier === '@tanstack/react-table') return {createColumnHelper: () => columnHelper};
        if (specifier === '@/components/data-table-column-header') return {DataTableColumnHeader: () => null};
        if (specifier === '@/components/status-badge') return {StatusBadge: () => null};
        if (specifier === './location-status') return {getLocationStatusLabel: (status) => status};
        if (specifier === '@/hooks/use-printer') return {usePrinter: () => ({})};
        if (specifier === '@/components/ui/toast') return {
            toast: {
                add: () => {
                }
            }
        };
        if (specifier === '@/lib/printer/label-templates') return {locationLabelTemplate: {}};
        if (specifier === '@/components/ui/dropdown-menu') {
            return {
                DropdownMenu: ({children}) => React.createElement('div', null, children),
                DropdownMenuContent: ({children}) => React.createElement('div', null, children),
                DropdownMenuGroup: ({children}) => React.createElement('div', null, children),
                DropdownMenuItem: ({children, ...props}) => React.createElement('button', props, children),
                DropdownMenuLabel: ({children}) => React.createElement('div', null, children),
                DropdownMenuTrigger: ({render}) => render,
            };
        }
        if (specifier === '@/components/ui/button') {
            return {Button: ({children, ...props}) => React.createElement('button', props, children)};
        }
        if (specifier === '@/components/ui/checkbox') {
            return {
                Checkbox: ({onCheckedChange, indeterminate, ...props}) => React.createElement('input', {
                    type: 'checkbox',
                    ...props,
                    'data-indeterminate': String(Boolean(indeterminate)),
                    onChange: (event) => onCheckedChange?.(event.currentTarget.checked),
                }),
            };
        }
        if (specifier === '@hugeicons/react') return {HugeiconsIcon: () => null};
        if (specifier === '@hugeicons/core-free-icons') {
            return {ClipboardCopy: {}, MoreHorizontalIcon: {}, PrinterIcon: {}};
        }
        if (specifier === '@/components/printer/label-preview-dialog') return {LabelPreviewDialog: () => null};
        if (specifier === '@/lib/location-slug') return {location_slug: '/loc/'};
        if (specifier === '@/lib/clipboard') return require('../../lib/clipboard.ts');
        if (specifier === '@/lib/printer/quick-print') return require('../../lib/printer/quick-print.ts');
        if (specifier === '@/lib/location-type') return locationTypes;
        if (specifier === '@/components/locations/change-location-parent-dialog') {
            return {
                ChangeLocationParentDialog: (props) => props.open
                    ? React.createElement('section', {
                        role: 'dialog',
                        'aria-label': 'Change Parent Dialog',
                        'data-location-id': props.locationId,
                        'data-location-name': props.locationName,
                        'data-can-remove-parent': String(props.canRemoveParent),
                    })
                    : null,
            };
        }
        throw new Error(`Unexpected dependency: ${specifier}`);
    },
    columnsModule,
    columnsModule.exports,
);

const {createLocationColumns} = columnsModule.exports;

afterEach(() => cleanup());

test('formats known enum values in the location table type cell', () => {
    const typeColumn = createLocationColumns(() => {
    }).find(({header}) => header === 'Type');

    assert.equal(typeColumn.cell({row: {original: {type: 'site'}}}), 'Physical Location');
    assert.equal(typeColumn.cell({row: {original: {type: 'zone'}}}), 'Zone');
    assert.equal(typeColumn.cell({row: {original: {type: 'container'}}}), 'Container');
});

test('keeps unknown types visible and missing types as a dash in the location table', () => {
    const typeColumn = createLocationColumns(() => {
    }).find(({header}) => header === 'Type');

    assert.equal(typeColumn.cell({row: {original: {type: 'Room'}}}), 'Room');
    assert.equal(typeColumn.cell({row: {original: {type: null}}}), '—');
    assert.equal(typeColumn.cell({row: {original: {type: ''}}}), '—');
});

test('location selection checkboxes toggle all page rows and individual rows', () => {
    const selectColumn = createLocationColumns(() => {
    }).find(({id}) => id === 'select');
    assert.ok(selectColumn, 'locations have a selection column');

    let selectedAll;
    const table = {
        getIsAllPageRowsSelected: () => false,
        getIsSomePageRowsSelected: () => true,
        toggleAllPageRowsSelected: (checked) => {
            selectedAll = checked;
        },
    };
    render(selectColumn.header({table}));

    const selectAll = screen.getByRole('checkbox', {name: 'Select all on this page'});
    assert.equal(selectAll.getAttribute('data-indeterminate'), 'true');
    fireEvent.click(selectAll);
    assert.equal(selectedAll, true);

    cleanup();
    let selectedRow;
    render(selectColumn.cell({
        row: {
            original: {id: '7', name: 'Shelf B'},
            getIsSelected: () => false,
            toggleSelected: (checked) => {
                selectedRow = checked;
            },
        }
    }));

    fireEvent.click(screen.getByRole('checkbox', {name: 'Select Shelf B'}));
    assert.equal(selectedRow, true);
});

test('opens the parent dialog from a location row action with the selected location', () => {
    const location = {
        id: 'location-1',
        name: 'Gallery',
        location: {id: 'parent-1', name: 'Museum'},
    };
    const actionsColumn = createLocationColumns(() => {
    }).find(({id}) => id === 'actions');
    render(actionsColumn.cell({row: {original: location}}));

    fireEvent.click(screen.getByRole('button', {name: /Parent Location/}));

    const dialog = screen.getByRole('dialog', {name: 'Change Parent Dialog'});
    assert.equal(dialog.getAttribute('data-location-id'), location.id);
    assert.equal(dialog.getAttribute('data-location-name'), location.name);
    assert.equal(dialog.getAttribute('data-can-remove-parent'), 'true');
});