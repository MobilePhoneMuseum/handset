import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, describe, it} from 'node:test';
import typescript from 'typescript';

const require = createRequire(import.meta.url);
const React = require('react');
const compiled = typescript.transpileModule(await readFile(new URL('./printer-status-button.tsx', import.meta.url), 'utf8'), {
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
globalThis.Event = dom.window.Event;
globalThis.MutationObserver = dom.window.MutationObserver;
Object.defineProperty(globalThis, 'navigator', {value: dom.window.navigator, configurable: true});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const {act, cleanup, render, screen} = await import('@testing-library/react');
const quickPrint = require('../../lib/printer/quick-print.ts');
let printer;

const loaded = {exports: {}};
new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier === '@/hooks/use-printer') return {usePrinter: () => printer};
        if (specifier === './printer-settings-dialog') {
            return {PrinterSettingsDialog: ({open}) => (open ? React.createElement('div', {role: 'dialog'}) : null)};
        }
        if (specifier === '@/lib/printer/quick-print') return quickPrint;
        if (specifier === '@hugeicons/react') return {HugeiconsIcon: () => null};
        if (specifier === '@hugeicons/core-free-icons') return {};
        if (specifier === '@/components/ui/sidebar') {
            return {
                SidebarMenuItem: ({children}) => React.createElement('li', null, children),
                SidebarMenuButton: ({children, tooltip, ...props}) => React.createElement('button', {
                    ...props,
                    'data-tooltip': tooltip
                }, children),
            };
        }
        if (specifier === '@/lib/utils') return {cn: (...classes) => classes.filter(Boolean).join(' ')};
        throw new Error(`Unexpected dependency: ${specifier}`);
    },
    loaded,
    loaded.exports,
);

const {getPrinterStatus, PrinterStatusButton} = loaded.exports;

describe('getPrinterStatus', () => {
    it('names each state, so it is not shown by colour alone', () => {
        const states = [
            [{isSupported: false, isConnected: false, isPrinting: false}, 'Not supported'],
            [{isSupported: true, isConnected: false, isPrinting: false}, 'Not connected'],
            [{isSupported: true, isConnected: true, isPrinting: true}, 'Printing'],
            [{isSupported: true, isConnected: true, isPrinting: false}, 'Connected'],
        ];
        for (const [state, label] of states) assert.equal(getPrinterStatus(state).label, label);
        assert.match(getPrinterStatus(states[2][0]).dotClassName, /motion-reduce:animate-none/);
    });
});

describe('PrinterStatusButton', () => {
    afterEach(() => cleanup());

    it('includes the status in its name and tooltip', () => {
        printer = {isSupported: true, isConnected: true, isPrinting: false};
        render(React.createElement(PrinterStatusButton));
        const button = screen.getByRole('button', {name: 'Label Printing: Connected'});
        assert.equal(button.dataset.tooltip, 'Label Printing: Connected');
        assert.equal(button.querySelectorAll('button').length, 0, 'no clickable element nested inside');
    });

    it('opens printer settings when asked from elsewhere, e.g. a not-connected error', () => {
        printer = {isSupported: true, isConnected: false, isPrinting: false};
        render(React.createElement(PrinterStatusButton));
        assert.equal(screen.queryByRole('dialog'), null);
        act(() => quickPrint.printerNotConnected().actionProps.onClick());
        assert.ok(screen.getByRole('dialog'));
    });
});
