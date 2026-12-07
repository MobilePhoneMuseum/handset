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
const switchPrimitive = require('@base-ui/react/switch');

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

// A minimal drawer: the trigger toggles it open, and its content only renders while open.
const DrawerContext = React.createContext({open: false, setOpen: () => undefined});
const drawerComponents = {
    Drawer: ({children}) => {
        const [open, setOpen] = React.useState(false);
        return React.createElement(DrawerContext.Provider, {value: {open, setOpen}}, children);
    },
    DrawerTrigger: ({render, children}) => {
        const {setOpen} = React.useContext(DrawerContext);
        return React.cloneElement(render, {onClick: () => setOpen(true)}, children);
    },
    DrawerContent: ({children}) => React.useContext(DrawerContext).open
        ? React.createElement('div', {role: 'dialog'}, children)
        : null,
    DrawerClose: ({children}) => {
        const {setOpen} = React.useContext(DrawerContext);
        return React.createElement('button', {type: 'button', onClick: () => setOpen(false)}, children);
    },
    DrawerHeader: ({children}) => React.createElement('header', null, children),
    DrawerFooter: ({children}) => React.createElement('footer', null, children),
    DrawerTitle: ({children}) => React.createElement('h2', null, children),
    DrawerDescription: ({children}) => React.createElement('p', null, children),
};

const element = (tag) => {
    const Element = ({children, ...props}) => React.createElement(tag, props, children);
    Element.displayName = tag;
    return Element;
};
const fieldComponents = {
    Field: element('div'),
    FieldContent: element('div'),
    FieldDescription: element('p'),
    FieldGroup: element('div'),
    FieldLabel: element('label'),
    FieldLegend: element('legend'),
    FieldSeparator: element('hr'),
    FieldSet: element('fieldset'),
    FieldTitle: element('span'),
};

const switchSource = await readFile(new URL('./ui/switch.tsx', import.meta.url), 'utf8');
const switchComponent = loadModule(compile(switchSource), (specifier) => {
    if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
    if (specifier === '@base-ui/react/switch') return switchPrimitive;
    if (specifier === 'cn') return require('cn');
    throw new Error(`Unexpected switch dependency: ${specifier}`);
});

const hookSource = await readFile(new URL('../hooks/use-local-configuration.ts', import.meta.url), 'utf8');
const localConfigurationHook = loadModule(compile(hookSource), (specifier) => {
    if (specifier === 'react') return React;
    if (specifier === 'react-use') return require('react-use');
    if (specifier === '@/lib/printer/types') return {LABEL_SIZES: ['small_50x20', 'small_45x20', 'medium_70x30']};
    throw new Error(`Unexpected hook dependency: ${specifier}`);
});

const scanFeedbackCalls = [];
const configurationSource = await readFile(new URL('./configuration-menu.tsx', import.meta.url), 'utf8');
const configurationMenu = loadModule(compile(configurationSource), (specifier) => {
    if (specifier === 'react') return React;
    if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
    if (specifier === '@hugeicons/react') return {HugeiconsIcon: () => null};
    if (specifier === '@hugeicons/core-free-icons') return {SlidersHorizontalIcon: {}};
    if (specifier === '@/components/ui/sidebar') return sidebarComponents;
    if (specifier === '@/components/ui/drawer') return drawerComponents;
    if (specifier === '@/components/ui/button') {
        return {Button: ({children, ...props}) => React.createElement('button', props, children)};
    }
    if (specifier === '@/components/ui/field') return fieldComponents;
    if (specifier === '@/components/ui/switch') return switchComponent;
    if (specifier === '@/components/printer/label-size-field') {
        return {LabelSizeField: () => React.createElement('div', null, 'Loaded Labels')};
    }
    if (specifier === '@/components/theme-field') {
        return {ThemeField: () => React.createElement('div', null, 'Theme')};
    }
    if (specifier === '@/hooks/use-local-configuration') return localConfigurationHook;
    if (specifier === '@/lib/scan-feedback') return {giveScanFeedback: (...args) => scanFeedbackCalls.push(args)};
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

function openConfiguration() {
    fireEvent.click(screen.getByRole('button', {name: 'Configure Handset...'}));
}

function getSwitch(title) {
    return screen.getByRole('switch', {name: new RegExp(`^${title}`)});
}

test('groups the options into Appearance, Label Printing, Scanning and Audit Mode sections', () => {
    render(React.createElement(configurationMenu.ConfigurationMenu));
    openConfiguration();

    const sections = [...document.querySelectorAll('fieldset')];
    assert.deepEqual(sections.map((section) => section.querySelector('legend').textContent.trim()),
        ['Appearance', 'Label Printing', 'Scanning', 'Audit Mode']);
    assert.match(sections[0].textContent, /Theme/);
    assert.ok(sections[1].contains(getSwitch('Autoprint on Creation')));
    assert.ok(sections[2].contains(getSwitch('Vibrate on Scan')));
    assert.ok(sections[2].contains(getSwitch('Beep on Scan')));
    assert.ok(sections[3].contains(getSwitch('Mark IMEI Scans for Label Printing')));
    assert.match(sections[3].textContent,
        /Scanning any IMEI or Serial in Audit Mode will automatically mark\s+the entry for batch label printing/);
});

test('toggles Autoprint on Creation and stores it in this browser', () => {
    render(React.createElement(configurationMenu.ConfigurationMenu));
    openConfiguration();

    const toggle = getSwitch('Autoprint on Creation');
    assert.equal(toggle.getAttribute('aria-checked'), 'false');
    fireEvent.click(toggle);

    assert.equal(getSwitch('Autoprint on Creation').getAttribute('aria-checked'), 'true');
    assert.equal(dom.window.localStorage.getItem('LABEL_AUTOPRINT'), 'true');
    assert.equal(dom.window.localStorage.getItem('AUDIT_MARK_IMEI_SCANS'), null);
});

test('toggles Mark IMEI Scans for Label Printing and stores it in this browser', () => {
    render(React.createElement(configurationMenu.ConfigurationMenu));
    openConfiguration();

    const toggle = getSwitch('Mark IMEI Scans for Label Printing');
    assert.equal(toggle.getAttribute('aria-checked'), 'false');
    fireEvent.click(toggle);

    assert.equal(getSwitch('Mark IMEI Scans for Label Printing').getAttribute('aria-checked'), 'true');
    assert.equal(dom.window.localStorage.getItem('AUDIT_MARK_IMEI_SCANS'), 'true');
    assert.equal(dom.window.localStorage.getItem('LABEL_AUTOPRINT'), null);
});

test('vibrates by default and beeps only once turned on, storing both in this browser', () => {
    render(React.createElement(configurationMenu.ConfigurationMenu));
    openConfiguration();

    assert.equal(getSwitch('Vibrate on Scan').getAttribute('aria-checked'), 'true');
    assert.equal(getSwitch('Beep on Scan').getAttribute('aria-checked'), 'false');
    scanFeedbackCalls.length = 0;
    fireEvent.click(getSwitch('Vibrate on Scan'));
    // Turning vibration off stays silent.
    assert.equal(scanFeedbackCalls.length, 0);
    fireEvent.click(getSwitch('Vibrate on Scan'));
    assert.deepEqual(scanFeedbackCalls, [['success', {vibration: true, sound: false}]]);
    fireEvent.click(getSwitch('Vibrate on Scan'));
    scanFeedbackCalls.length = 0;
    fireEvent.click(getSwitch('Beep on Scan'));

    assert.equal(dom.window.localStorage.getItem('SCAN_VIBRATION'), 'false');
    assert.equal(dom.window.localStorage.getItem('SCAN_SOUND'), 'true');
    // Turning the beep on plays an example; turning it off stays silent.
    assert.deepEqual(scanFeedbackCalls, [['success', {vibration: false, sound: true}]]);
    fireEvent.click(getSwitch('Beep on Scan'));
    assert.equal(scanFeedbackCalls.length, 1);
});

test('hydrates without a mismatch when the stored values are true', async () => {
    dom.window.localStorage.setItem('LABEL_AUTOPRINT', 'true');
    dom.window.localStorage.setItem('AUDIT_MARK_IMEI_SCANS', 'true');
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

        openConfiguration();
        for (const title of ['Autoprint on Creation', 'Mark IMEI Scans for Label Printing']) {
            const toggle = getSwitch(title);
            assert.equal(toggle.getAttribute('aria-checked'), 'true', title);
            assert.equal(toggle.hasAttribute('aria-disabled') || toggle.hasAttribute('data-disabled'), false, title);
        }
    } finally {
        console.error = originalConsoleError;
        if (root) {
            await act(async () => root.unmount());
        }
    }
});
