import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import test from 'node:test';
import typescript from 'typescript';

const require = createRequire(import.meta.url);
const React = require('react');
const source = await readFile(new URL('./status-badge.tsx', import.meta.url), 'utf8');
const compiled = typescript.transpileModule(source, {
    compilerOptions: {
        esModuleInterop: true,
        jsx: typescript.JsxEmit.ReactJSX,
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020,
    },
}).outputText;
const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.MutationObserver = dom.window.MutationObserver;
Object.defineProperty(globalThis, 'navigator', {value: dom.window.navigator, configurable: true});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const {cleanup, render} = await import('@testing-library/react');
const RecycleIcon = {name: 'recycle'};
const Journal = {name: 'journal'};
const RocketIcon = {name: 'rocket'};
const HugeiconsIcon = ({icon}) => React.createElement('span', {'data-icon': icon.name});
const Badge = ({children, variant = 'default'}) => React.createElement('span', {'data-variant': variant}, children);
const componentModule = {exports: {}};

new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier === '@hugeicons/react') return {HugeiconsIcon};
        if (specifier === '@hugeicons/core-free-icons') return {RecycleIcon, Journal, RocketIcon};
        if (specifier === '@/components/ui/badge') return {Badge};
        throw new Error(`Unexpected dependency: ${specifier}`);
    },
    componentModule,
    componentModule.exports,
);

const {StatusBadge} = componentModule.exports;

function renderStatusBadge(props) {
    const {container} = render(React.createElement(StatusBadge, props));
    return container.firstElementChild;
}

test('renders known statuses with their variants and icons', () => {
    const cases = [
        {status: 'deleted', variant: 'destructive', icon: 'recycle'},
        {status: 'draft', variant: 'secondary', icon: 'journal'},
        {status: 'published', variant: 'default', icon: 'rocket'},
    ];

    for (const {status, variant, icon} of cases) {
        const label = renderStatusBadge({status});
        assert.equal(label.textContent, status);
        assert.equal(label.closest('[data-variant]').getAttribute('data-variant'), variant);
        assert.equal(label.parentElement.querySelector('[data-icon]')?.getAttribute('data-icon'), icon);
        cleanup();
    }
});

test('allows location-specific labels and keeps unknown statuses as plain badges', () => {
    const label = renderStatusBadge({status: 'deleted', label: 'Legacy'});
    assert.equal(label.textContent, 'Legacy');
    assert.equal(label.closest('[data-variant]').getAttribute('data-variant'), 'destructive');
    cleanup();

    const unknownLabel = renderStatusBadge({status: 'archived'});
    assert.equal(unknownLabel.closest('[data-variant]').getAttribute('data-variant'), 'default');
    assert.equal(unknownLabel.parentElement.querySelector('[data-icon]'), null);
    cleanup();
});

test('renders null statuses as empty badges and supports plain detail badges', () => {
    const emptyStatus = renderStatusBadge({status: null});
    assert.equal(emptyStatus.textContent, '');
    assert.equal(emptyStatus.closest('[data-variant]').getAttribute('data-variant'), 'default');
    cleanup();

    const plainStatus = renderStatusBadge({status: 'deleted', label: 'Legacy', plain: true});
    assert.equal(plainStatus.textContent, 'Legacy');
    assert.equal(plainStatus.closest('[data-variant]').getAttribute('data-variant'), 'default');
    assert.equal(plainStatus.parentElement.querySelector('[data-icon]'), null);
    cleanup();
});