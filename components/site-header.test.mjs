import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import test from 'node:test';
import typescript from 'typescript';

const require = createRequire(import.meta.url);
const React = require('react');
const source = await readFile(new URL('./site-header.tsx', import.meta.url), 'utf8');
const compiled = typescript.transpileModule(source, {
    compilerOptions: {
        esModuleInterop: true,
        jsx: typescript.JsxEmit.ReactJSX,
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020,
    },
}).outputText;
const dom = new JSDOM('<!doctype html><html><head><title></title></head><body></body></html>', {url: 'http://localhost'});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.MutationObserver = dom.window.MutationObserver;
Object.defineProperty(globalThis, 'navigator', {value: dom.window.navigator, configurable: true});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const {cleanup, render} = await import('@testing-library/react');
const componentModule = {exports: {}};

new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier === '@/components/ui/separator') return {Separator: () => null};
        if (specifier === '@/components/ui/sidebar') return {SidebarTrigger: () => null};
        if (specifier === '@/components/site-brand') return {SiteBrand: () => null};
        if (specifier === '@/components/header-quick-scan-button') return {HeaderQuickScanButton: () => null};
        if (specifier === '@/lib/env') return {__esModule: true, default: {siteName: ''}};
        throw new Error(`Unexpected dependency: ${specifier}`);
    },
    componentModule,
    componentModule.exports,
);

const {SiteHeader, stripTitleSuffix} = componentModule.exports;

test('strips the site name suffix added by the root title template', () => {
    assert.equal(stripTitleSuffix('Quick Scan · Handset'), 'Quick Scan');
    assert.equal(stripTitleSuffix('Handset'), 'Handset');
    assert.equal(stripTitleSuffix('Handset · Handset'), 'Handset');
    assert.equal(stripTitleSuffix('Other · Site'), 'Other · Site');
});

test('shows the bare page title without adding a heading', () => {
    document.title = 'Audit Location · Handset';
    const {container} = render(React.createElement(SiteHeader));

    assert.equal(container.querySelector('h1'), null);
    assert.equal(container.querySelector('header span').textContent, 'Audit Location');
    cleanup();
});
