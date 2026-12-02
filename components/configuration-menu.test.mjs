import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, test} from 'node:test';
import typescript from 'typescript';

const dom = new JSDOM('<!doctype html><html><body></body></html>', {
    pretendToBeVisual: true,
    url: 'http://localhost',
});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.Element = dom.window.Element;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.Node = dom.window.Node;
globalThis.MutationObserver = dom.window.MutationObserver;
globalThis.localStorage = dom.window.localStorage;
globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window);
globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window);
globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
Object.defineProperty(globalThis, 'navigator', {value: dom.window.navigator, configurable: true});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const require = createRequire(import.meta.url);
const React = require('react');
const {act, cleanup, fireEvent, render, screen} = await import('@testing-library/react');
const {hydrateRoot} = await import('react-dom/client');
const {renderToString} = await import('react-dom/server');
const menuPrimitive = require('@base-ui/react/menu');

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
    const compiledExports = {};
    new Function('require', 'exports', compiled)(resolve, compiledExports);
    return compiledExports;
}

const sidebarComponents = {
    SidebarGroup: ({children, ...props}) => React.createElement('section', props, children),
    SidebarGroupContent: ({children, ...props}) => React.createElement('div', props, children),
    SidebarGroupLabel: ({children, ...props}) => React.createElement('div', props, children),
    SidebarMenu: ({children, ...props}) => React.createElement('ul', props, children),
    SidebarMenuButton: React.forwardRef(function SidebarMenuButton({children, ...props}, ref) {
        return React.createElement('button', {...props, ref}, children);
    }),
    SidebarMenuItem: ({children, ...props}) => React.createElement('li', props, children),
};

const dropdownSource = await readFile(new URL('../components/ui/dropdown-menu.tsx', import.meta.url), 'utf8');
const dropdownMenu = loadModule(compile(dropdownSource), (specifier) => {
    if (specifier === 'react') return React;
    if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
    if (specifier === '@base-ui/react/menu') return menuPrimitive;
    if (specifier === '@/lib/utils') return {cn: (...values) => values.filter(Boolean).join(' ')};
    if (specifier === '@hugeicons/react') return {HugeiconsIcon: () => null};
    if (specifier === '@hugeicons/core-free-icons') return {ArrowRight01Icon: {}, Tick02Icon: {}};
    throw new Error(`Unexpected dropdown dependency: ${specifier}`);
});

const hookSource = await readFile(new URL('../hooks/use-local-configuration.ts', import.meta.url), 'utf8');
const localConfigurationHook = loadModule(compile(hookSource), (specifier) => {
    if (specifier === 'react') return React;
    if (specifier === 'react-use') return require('react-use');
    if (specifier === '@/lib/printer/types') return {LABEL_SIZES: ['small_50x20', 'small_45x20', 'medium_70x30']};
    throw new Error(`Unexpected hook dependency: ${specifier}`);
});

const configurationSource = await readFile(new URL('./configuration-menu.tsx', import.meta.url), 'utf8');
const configurationMenu = loadModule(compile(configurationSource), (specifier) => {
    if (specifier === 'react') return React;
    if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
    if (specifier === '@hugeicons/react') return {HugeiconsIcon: () => null};
    if (specifier === '@hugeicons/core-free-icons') return {SlidersHorizontalIcon: {}};
    if (specifier === '@/components/ui/dropdown-menu') return dropdownMenu;
    if (specifier === '@/components/ui/sidebar') return sidebarComponents;
    if (specifier === '@/hooks/use-local-configuration') return localConfigurationHook;
    throw new Error(`Unexpected configuration menu dependency: ${specifier}`);
});

const navSecondarySource = await readFile(new URL('./nav-secondary.tsx', import.meta.url), 'utf8');
const navSecondary = loadModule(compile(navSecondarySource), (specifier) => {
    if (specifier === 'react') return React;
    if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
    if (specifier === '@/components/ui/sidebar') return sidebarComponents;
    if (specifier === '@/components/printer/printer-status-button') {
        return {
            PrinterStatusButton: () => React.createElement('li', null,
                React.createElement('button', null, 'Label Printing'))
        };
    }
    if (specifier === '@/components/configuration-menu') return configurationMenu;
    throw new Error(`Unexpected sidebar dependency: ${specifier}`);
});

afterEach(() => {
    cleanup();
    dom.window.document.body.innerHTML = '';
    dom.window.localStorage.clear();
});

test('places Configure Handset immediately after Label Printing', () => {
    const {container} = render(React.createElement(navSecondary.NavSecondary));
    const buttons = [...container.querySelectorAll('button')].map((button) => button.textContent.trim());

    assert.deepEqual(buttons, ['Label Printing', 'Configure Handset...']);
});

test('exposes an accessible, keyboard-operable Autoprint on Creation checkbox', () => {
    const {unmount} = render(React.createElement(configurationMenu.ConfigurationMenu));
    const trigger = screen.getByRole('button', {name: 'Configure Handset...'});
    fireEvent.click(trigger);

    const checkbox = screen.getByRole('menuitemcheckbox', {name: 'Autoprint on Creation'});
    assert.equal(checkbox.getAttribute('aria-checked'), 'false');
    fireEvent.keyDown(checkbox, {key: ' '});

    assert.equal(checkbox.getAttribute('aria-checked'), 'true');
    assert.equal(dom.window.localStorage.getItem('LABEL_AUTOPRINT'), 'true');
    unmount();
});

test('hydrates without a mismatch when the stored value is true', async () => {
    dom.window.localStorage.setItem('LABEL_AUTOPRINT', 'true');
    const container = document.createElement('div');
    container.innerHTML = renderToString(React.createElement(configurationMenu.ConfigurationMenu));
    document.body.append(container);
    const errors = [];
    const originalConsoleError = console.error;
    let root;
    console.error = (...args) => errors.push(args.join(' '));

    try {
        await act(async () => {
            root = hydrateRoot(container, React.createElement(configurationMenu.ConfigurationMenu));
        });
        assert.deepEqual(errors, []);

        fireEvent.click(screen.getByRole('button', {name: 'Configure Handset...'}));
        const checkbox = screen.getByRole('menuitemcheckbox', {name: 'Autoprint on Creation'});
        assert.equal(checkbox.getAttribute('aria-checked'), 'true');
        assert.equal(checkbox.hasAttribute('aria-disabled'), false);
    } finally {
        console.error = originalConsoleError;
        if (root) {
            await act(async () => root.unmount());
        }
    }
});