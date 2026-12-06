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

// Passes the props tests look at through to a plain element.
const element = (tag, slot) => function MockSlot({children, variant, role, 'data-state': state, className, ...rest}) {
    return React.createElement(tag, {
        'data-slot': slot,
        'data-variant': variant,
        role,
        'data-state': state,
        className, ...rest
    }, children);
};

const {DataTableCardList, groupCellsBySlot} = await load('./data-table-card-list.tsx', {
    '@/components/ui/checkbox': {
        Checkbox: ({onCheckedChange, indeterminate, checked, ...props}) => React.createElement('input', {
            type: 'checkbox',
            checked: Boolean(checked),
            ...props,
            'data-indeterminate': String(Boolean(indeterminate)),
            onChange: (event) => onCheckedChange?.(event.currentTarget.checked),
        }),
    },
    '@/components/ui/field': {
        Field: element('div', 'field'),
        FieldLabel: ({children, htmlFor}) => React.createElement('label', {htmlFor}, children),
    },
    '@/components/ui/item': {
        Item: element('div', 'item'),
        ItemActions: element('div', 'item-actions'),
        ItemContent: element('div', 'item-content'),
        ItemGroup: element('div', 'item-group'),
        ItemMedia: element('div', 'item-media'),
        ItemSeparator: element('hr', 'item-separator'),
        ItemTitle: element('div', 'item-title'),
    },
    '@/components/ui/skeleton': {Skeleton: () => React.createElement('div', {'data-slot': 'skeleton'})},
    '@/lib/utils': {cn: (...classes) => classes.filter(Boolean).join(' ')},
    './data-table-features': {},
    './data-table-empty': {DataTableEmpty: () => React.createElement('p', null, 'No results')},
    './data-table-sort': {DataTableSort: () => null},
});

afterEach(() => cleanup());

const columns = {
    select: {id: 'select', columnDef: {meta: {card: 'select'}}},
    id: {id: 'id', columnDef: {meta: {label: 'ID', card: 'subtitle'}}},
    name: {id: 'name', columnDef: {meta: {label: 'Name', card: 'title'}}},
    serial: {id: 'serial', columnDef: {meta: {label: 'Serial', card: 'field'}}},
    lifecycle: {id: 'lifecycle', columnDef: {meta: {label: 'Lifecycle', card: 'badge'}}},
    notes: {id: 'notes', columnDef: {meta: {label: 'Notes', card: 'detail'}}},
    actions: {id: 'actions', columnDef: {meta: {card: 'actions'}}},
    hiddenOnCards: {id: 'hiddenOnCards', columnDef: {meta: {label: 'Internal'}}},
};

function makeRow(id, {selected = false, ...overrides} = {}) {
    const values = {
        select: 'select-box', id: `ID-${id}`, name: `Name ${id}`, serial: `SN-${id}`, lifecycle: 'Active',
        notes: `Notes about ${id}`, actions: 'row-menu', hiddenOnCards: 'internal-only', ...overrides,
    };
    return {
        id,
        getIsSelected: () => selected,
        getVisibleCells: () => Object.entries(values).map(([column, value]) => ({
            id: `${id}_${column}`, column: columns[column], value, getValue: () => value,
        })),
    };
}

function makeTable(rows, overrides = {}) {
    return {
        FlexRender: ({cell}) => React.createElement('span', null, cell.value),
        getRowModel: () => ({rows}),
        getVisibleLeafColumns: () => Object.values(columns),
        getIsAllPageRowsSelected: () => false,
        getIsSomePageRowsSelected: () => false,
        toggleAllPageRowsSelected: () => {
        },
        ...overrides,
    };
}

test('groups visible cells by card slot and leaves out columns without one', () => {
    const slots = groupCellsBySlot(makeRow('1'));

    assert.deepEqual(Object.keys(slots).sort(), ['actions', 'badge', 'detail', 'field', 'select', 'subtitle', 'title']);
    assert.deepEqual(slots.field.map((cell) => cell.value), ['SN-1']);
});

test('leaves out facts with nothing to show', () => {
    for (const empty of [null, undefined, '']) {
        const slots = groupCellsBySlot(makeRow('1', {serial: empty, notes: empty, id: empty}));
        assert.equal(slots.field, undefined);
        assert.equal(slots.detail, undefined);
        assert.equal(slots.subtitle, undefined);
    }
});

test('renders each row as a list item with its cells in their slots', () => {
    render(React.createElement(DataTableCardList, {
        table: makeTable([makeRow('1')]),
        isLoading: false,
        skeletonCount: 3
    }));

    const card = screen.getByRole('listitem');
    assert.equal(card.dataset.variant, 'default');
    assert.equal(card.querySelector('[data-slot=item-media]').textContent, 'select-box');
    assert.equal(card.querySelector('[data-slot=item-title]').textContent, 'Name 1');
    // The badge leads the line of facts, so the title keeps the full width; the actions sit at the row's end.
    assert.equal(screen.getByText('Active').closest('dl').firstElementChild.textContent, 'LifecycleActive');
    assert.equal(card.querySelector('[data-slot=item-actions]').textContent, 'row-menu');
    // Long text gets its own line, outside the facts.
    assert.equal(screen.getByText('Notes about 1').tagName, 'P');
    assert.equal(screen.getByText('Notes about 1').closest('dl'), null);
    // The identifier's label is for screen readers only; fields show theirs.
    assert.equal(screen.getByText('ID').className, 'sr-only');
    assert.equal(screen.getByText('Serial').tagName, 'DT');
    assert.equal(screen.getByText('SN-1').closest('dd').previousElementSibling.textContent, 'Serial');
    assert.equal(screen.queryByText('internal-only'), null);
});

test('divides rows with separators rather than boxing each one', () => {
    const {container} = render(React.createElement(DataTableCardList, {
        table: makeTable([makeRow('1'), makeRow('2'), makeRow('3')]), isLoading: false, skeletonCount: 3,
    }));

    assert.equal(container.querySelectorAll('[data-slot=item-separator]').length, 2);
});

test('marks selected rows with the muted variant', () => {
    render(React.createElement(DataTableCardList, {
        table: makeTable([makeRow('1', {selected: true}), makeRow('2')]), isLoading: false, skeletonCount: 3,
    }));

    const [selected, unselected] = screen.getAllByRole('listitem');
    assert.equal(selected.dataset.variant, 'muted');
    assert.equal(selected.dataset.state, 'selected');
    assert.equal(unselected.dataset.variant, 'default');
});

test('selects the whole page from the card view', () => {
    const calls = [];
    render(React.createElement(DataTableCardList, {
        table: makeTable([makeRow('1')], {toggleAllPageRowsSelected: (checked) => calls.push(checked)}),
        isLoading: false,
        skeletonCount: 3,
    }));

    fireEvent.click(screen.getByLabelText('Select page'));
    assert.deepEqual(calls, [true]);
});

test('shows skeleton cards while the first page loads, and the empty state when there are no rows', () => {
    const {rerender} = render(React.createElement(DataTableCardList, {
        table: makeTable([]),
        isLoading: true,
        skeletonCount: 3
    }));
    assert.equal(screen.getAllByRole('listitem').length, 3);
    assert.equal(screen.queryByLabelText('Select page'), null);

    rerender(React.createElement(DataTableCardList, {table: makeTable([]), isLoading: false, skeletonCount: 3}));
    assert.ok(screen.getByText('No results'));
});
