import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, beforeEach, describe, it} from 'node:test';
import typescript from 'typescript';

const require = createRequire(import.meta.url);
const React = require('react');
const compiled = typescript.transpileModule(await readFile(new URL('./keyboard-shortcuts.tsx', import.meta.url), 'utf8'), {
    compilerOptions: {
        esModuleInterop: true,
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020
    },
}).outputText;
const dom = new JSDOM('<!doctype html><html><body></body></html>', {url: 'http://localhost/products'});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.Element = dom.window.Element;
globalThis.MutationObserver = dom.window.MutationObserver;
Object.defineProperty(globalThis, 'navigator', {value: dom.window.navigator, configurable: true});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const {cleanup, fireEvent, render, screen} = await import('@testing-library/react');
let pushes;
const loaded = {exports: {}};
new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'next/navigation') return {useRouter: () => ({push: (href) => pushes.push(href)})};
        throw new Error(`Unexpected dependency: ${specifier}`);
    },
    loaded,
    loaded.exports,
);
const {KeyboardShortcuts} = loaded.exports;

function Page() {
    return React.createElement(React.Fragment, null,
        React.createElement(KeyboardShortcuts),
        React.createElement('input', {'aria-label': 'Search', 'data-search-shortcut': ''}),
        React.createElement('input', {'aria-label': 'Note'}),
        React.createElement('button', null, 'Plain'),
    );
}

describe('KeyboardShortcuts', {concurrency: false}, () => {
    beforeEach(() => {
        pushes = [];
        render(React.createElement(Page));
    });
    afterEach(() => cleanup());

    it('focuses the search box on "/"', () => {
        screen.getByRole('button', {name: 'Plain'}).focus();
        fireEvent.keyDown(document.activeElement, {key: '/'});
        assert.equal(document.activeElement, screen.getByRole('textbox', {name: 'Search'}));
    });

    it('opens Quick Scan on "g" then "s"', () => {
        fireEvent.keyDown(document.body, {key: 'g'});
        fireEvent.keyDown(document.body, {key: 's'});
        assert.deepEqual(pushes, ['/quick-scan']);
        fireEvent.keyDown(document.body, {key: 's'});
        assert.deepEqual(pushes, ['/quick-scan'], '"s" alone does nothing');
    });

    it('stays out of the way while typing or with modifier keys', () => {
        const note = screen.getByRole('textbox', {name: 'Note'});
        note.focus();
        fireEvent.keyDown(note, {key: '/'});
        assert.equal(document.activeElement, note);
        fireEvent.keyDown(note, {key: 'g'});
        fireEvent.keyDown(note, {key: 's'});

        fireEvent.keyDown(document.body, {key: 'g', ctrlKey: true});
        fireEvent.keyDown(document.body, {key: 's'});
        fireEvent.keyDown(document.body, {key: '/', metaKey: true});
        assert.deepEqual(pushes, []);
        assert.equal(document.activeElement, note);
    });
});
