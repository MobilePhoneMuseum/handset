import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, test} from 'node:test';
import typescript from 'typescript';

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

async function load(file, mocks) {
    const source = await readFile(new URL(file, import.meta.url), 'utf8');
    const compiled = typescript.transpileModule(source, {
        compilerOptions: {
            esModuleInterop: true,
            jsx: typescript.JsxEmit.ReactJSX,
            module: typescript.ModuleKind.CommonJS,
            target: typescript.ScriptTarget.ES2020,
        },
    }).outputText;
    const loaded = {exports: {}};
    new Function('require', 'module', 'exports', compiled)((specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier in mocks) return mocks[specifier];
        throw new Error(`Unexpected dependency: ${specifier}`);
    }, loaded, loaded.exports);
    return loaded.exports;
}

const {DataTableSort} = await load('./data-table-sort.tsx', {
    '@hugeicons/react': {HugeiconsIcon: () => null},
    '@hugeicons/core-free-icons': {ArrowDownIcon: {}, ArrowUpIcon: {}},
    '@/components/ui/button': {Button: ({children, ...props}) => React.createElement('button', props, children)},
    // A native select stands in for the Base UI one: same items, value and onValueChange.
    '@/components/ui/select': {
        Select: ({items, value, onValueChange}) => React.createElement('select', {
                'aria-label': 'Sort by',
                value: value ?? '',
                onChange: (event) => onValueChange(event.currentTarget.value),
            }, React.createElement('option', {value: ''}, 'Sort by'),
            items.map((item) => React.createElement('option', {key: item.value, value: item.value}, item.label))),
        SelectContent: () => null,
        SelectGroup: () => null,
        SelectItem: () => null,
        SelectTrigger: () => null,
        SelectValue: () => null,
    },
    './data-table-features': {},
});

afterEach(() => cleanup());

function makeTable(sorting) {
    const calls = [];
    const column = (id, label, canSort) => ({id, columnDef: {meta: {label}}, getCanSort: () => canSort});
    return {
        calls,
        table: {
            state: {sorting},
            setSorting: (next) => calls.push(next),
            getAllLeafColumns: () => [column('select', undefined, false), column('id', 'ID', true), column('name', 'Name', true)],
        },
    };
}

test('offers the sortable columns by label and keeps the direction when the field changes', () => {
    const {table, calls} = makeTable([{id: 'id', desc: true}]);
    render(React.createElement(DataTableSort, {table}));

    const select = screen.getByLabelText('Sort by');
    assert.deepEqual([...select.options].map((option) => option.text), ['Sort by', 'ID', 'Name']);
    fireEvent.change(select, {target: {value: 'name'}});
    assert.deepEqual(calls, [[{id: 'name', desc: true}]]);
});

test('flips the sort direction', () => {
    const {table, calls} = makeTable([{id: 'name', desc: false}]);
    render(React.createElement(DataTableSort, {table}));

    fireEvent.click(screen.getByRole('button', {name: 'Sorted ascending; sort descending'}));
    assert.deepEqual(calls, [[{id: 'name', desc: true}]]);
});

test('disables the direction button until something is sorted', () => {
    const {table} = makeTable([]);
    render(React.createElement(DataTableSort, {table}));

    assert.equal(screen.getByRole('button').disabled, true);
});
