import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, describe, it} from 'node:test';
import typescript from 'typescript';

const require = createRequire(import.meta.url);
const dom = new JSDOM('<!doctype html><html><body></body></html>', {url: 'http://localhost', pretendToBeVisual: true});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.HTMLInputElement = dom.window.HTMLInputElement;
globalThis.Element = dom.window.Element;
globalThis.Node = dom.window.Node;
globalThis.NodeFilter = dom.window.NodeFilter;
globalThis.DocumentFragment = dom.window.DocumentFragment;
globalThis.ShadowRoot = dom.window.ShadowRoot;
globalThis.MutationObserver = dom.window.MutationObserver;
globalThis.getComputedStyle = dom.window.getComputedStyle;
globalThis.requestAnimationFrame = dom.window.requestAnimationFrame;
globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame;
globalThis.ResizeObserver ??= class {
    observe() {
    }

    unobserve() {
    }

    disconnect() {
    }
};
dom.window.ResizeObserver = globalThis.ResizeObserver;
Object.defineProperty(globalThis, 'navigator', {value: dom.window.navigator, configurable: true});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = require('react');
const {act, cleanup, fireEvent, render, screen} = await import('@testing-library/react');

function compile(source) {
    return typescript.transpileModule(source, {
        compilerOptions: {
            esModuleInterop: true,
            jsx: typescript.JsxEmit.ReactJSX,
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

const MockButton = React.forwardRef(function MockButton(props, ref) {
    return React.createElement('button', {...props, ref});
});
// The trigger's `render` element is dropped; these tests type into the input rather than use the trigger.
const MockInputGroupButton = React.forwardRef(function MockInputGroupButton(props, ref) {
    const buttonProps = {...props};
    delete buttonProps.render;
    return React.createElement('button', {...buttonProps, ref, type: 'button'});
});
const MockInputGroupInput = React.forwardRef(function MockInputGroupInput(props, ref) {
    return React.createElement('input', {...props, ref});
});

// The real shadcn combobox on Base UI, with the input-group pieces it renders reduced to plain elements.
const comboboxUi = loadModule(compile(await readFile(new URL('../ui/combobox.tsx', import.meta.url), 'utf8')), (specifier) => {
    if (specifier === 'react') return React;
    if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
    if (specifier === '@base-ui/react') return require('@base-ui/react');
    if (specifier === 'cn') return {cn: (...classes) => classes.filter(Boolean).join(' ')};
    if (specifier === '@hugeicons/react') return {HugeiconsIcon: () => null};
    if (specifier === '@hugeicons/core-free-icons') return {};
    if (specifier === '@/components/ui/button') return {Button: MockButton};
    if (specifier === '@/components/ui/input-group') {
        return {
            InputGroup: ({children}) => React.createElement('div', null, children),
            InputGroupAddon: ({children}) => React.createElement('div', null, children),
            InputGroupButton: MockInputGroupButton,
            InputGroupInput: MockInputGroupInput,
        };
    }
    throw new Error(`Unexpected combobox dependency: ${specifier}`);
});

const {AssetTypeCombobox} = loadModule(compile(await readFile(new URL('./asset-type-combobox.tsx', import.meta.url), 'utf8')), (specifier) => {
    if (specifier === 'react') return React;
    if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
    if (specifier === '@/components/ui/combobox') return comboboxUi;
    if (specifier === '@/lib/asset-type') return require('../../lib/asset-type.ts');
    throw new Error(`Unexpected asset type dependency: ${specifier}`);
});

const changes = [];

function Harness({initialValue = ''}) {
    const [value, setValue] = React.useState(initialValue);
    return React.createElement(React.Fragment, null,
        React.createElement('label', {htmlFor: 'asset-type'}, 'Type'),
        React.createElement(AssetTypeCombobox, {
            id: 'asset-type',
            value,
            onChange: (next) => {
                changes.push(next);
                setValue(next);
            },
        }),
        React.createElement('output', {'data-testid': 'value'}, value),
        React.createElement('button', {type: 'button'}, 'Elsewhere'),
    );
}

// Base UI only opens the list for typed input, which carries an inputType (autofill does not).
async function typeInto(input, value) {
    await act(async () => {
        input.focus();
        const setValue = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set;
        setValue.call(input, value);
        input.dispatchEvent(new dom.window.InputEvent('input', {bubbles: true, inputType: 'insertText', data: value}));
    });
    await flush();
}

async function flush() {
    for (let index = 0; index < 5; index += 1) {
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
    }
}

afterEach(() => {
    cleanup();
    changes.length = 0;
});

describe('AssetTypeCombobox', {concurrency: false}, () => {
    it('suggests matching types as you type and fills in the picked one', async () => {
        render(React.createElement(Harness));
        const input = screen.getByLabelText('Type');

        await typeInto(input, 'p');

        const options = screen.getAllByRole('option').map((option) => option.textContent);
        assert.deepEqual(options, ['Power Supply', 'Printer', 'Promotional Material', 'Packaging']);

        await act(async () => {
            fireEvent.click(screen.getByRole('option', {name: 'Printer'}));
        });
        await flush();

        assert.equal(screen.getByTestId('value').textContent, 'Printer');
        assert.equal(input.value, 'Printer');
    });

    it('keeps a custom type that is not a suggestion, after leaving the field', async () => {
        render(React.createElement(Harness));
        const input = screen.getByLabelText('Type');
        const elsewhere = screen.getByRole('button', {name: 'Elsewhere'});

        await typeInto(input, 'Display Stand');
        assert.match(document.body.textContent, /"Display Stand" will be saved as a new type\./);

        await act(async () => {
            fireEvent.keyDown(input, {key: 'Escape'});
            input.blur();
            fireEvent.pointerDown(elsewhere);
            fireEvent.mouseDown(elsewhere);
            fireEvent.click(elsewhere);
        });
        await flush();

        assert.equal(screen.getByTestId('value').textContent, 'Display Stand');
        assert.equal(input.value, 'Display Stand');
    });

    it('picks the first matching suggestion with Enter', async () => {
        render(React.createElement(Harness));
        const input = screen.getByLabelText('Type');

        await typeInto(input, 'bat');
        await act(async () => {
            fireEvent.keyDown(input, {key: 'Enter'});
        });
        await flush();

        assert.equal(screen.getByTestId('value').textContent, 'Battery');
    });

    it('shows an existing value, and clears back to empty', async () => {
        render(React.createElement(Harness, {initialValue: 'Battery'}));
        const input = screen.getByLabelText('Type');
        assert.equal(input.value, 'Battery');

        await typeInto(input, '');

        assert.equal(screen.getByTestId('value').textContent, '');
    });
});
