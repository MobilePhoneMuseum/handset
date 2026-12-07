import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, describe, it} from 'node:test';
import typescript from 'typescript';

const require = createRequire(import.meta.url);
const React = require('react');
const source = await readFile(new URL('./query-error.tsx', import.meta.url), 'utf8');
const compiled = typescript.transpileModule(source, {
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
globalThis.MutationObserver = dom.window.MutationObserver;
Object.defineProperty(globalThis, 'navigator', {value: dom.window.navigator, configurable: true});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const {act, cleanup, fireEvent, render, screen} = await import('@testing-library/react');
const productLocationErrors = await import('../lib/product-location-errors.ts');
const element = (tag, extra = {}) => {
    const Element = ({children, ...props}) => React.createElement(tag, {...extra, ...props}, children);
    Element.displayName = tag;
    return Element;
};

const loaded = {exports: {}};
new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier === '@hugeicons/react') return {HugeiconsIcon: () => null};
        if (specifier === '@hugeicons/core-free-icons') return {};
        if (specifier === '@/components/ui/alert') {
            return {
                Alert: element('div', {role: 'alert'}),
                AlertTitle: element('h2'),
                AlertDescription: element('div')
            };
        }
        if (specifier === '@/components/ui/button') return {Button: element('button')};
        if (specifier === '@/lib/product-location-errors') return productLocationErrors;
        if (specifier === '@/lib/utils') return {cn: (...classes) => classes.filter(Boolean).join(' ')};
        throw new Error(`Unexpected dependency: ${specifier}`);
    },
    loaded,
    loaded.exports,
);

const {describeQueryError, QueryError} = loaded.exports;

describe('describeQueryError', () => {
    it('explains permission, connection and other failures in plain language', () => {
        assert.match(describeQueryError(new Error('You don\'t have permission to access this.')), /do not have permission/);
        assert.match(describeQueryError(new TypeError('Failed to fetch')), /could not be reached/);
        assert.match(describeQueryError(Object.assign(new Error('Response not successful'), {name: 'ServerError'})), /could not be reached/);
        assert.match(describeQueryError(new Error('Unexpected token')), /Something went wrong/);
        assert.match(describeQueryError('not an error'), /Something went wrong/);
    });
});

describe('QueryError', () => {
    afterEach(() => cleanup());

    it('names what failed and keeps the technical message behind Details', () => {
        render(React.createElement(QueryError, {subject: 'products', error: new Error('Response not successful')}));
        assert.equal(screen.getByRole('heading').textContent, 'Unable to load products');
        assert.equal(screen.getByText('Details').closest('details').open, false);
        assert.ok(screen.getByText('Response not successful'));
        assert.equal(screen.queryByRole('button'), null);
    });

    it('retries, disabling the button until the retry settles', async () => {
        let settle;
        let retries = 0;
        render(React.createElement(QueryError, {
            subject: 'this asset',
            error: new Error('boom'),
            onRetry: () => {
                retries += 1;
                return new Promise((resolve, reject) => {
                    settle = reject;
                });
            },
        }));

        await act(async () => fireEvent.click(screen.getByRole('button', {name: 'Retry'})));
        assert.equal(retries, 1);
        assert.equal(screen.getByRole('button', {name: 'Retrying...'}).disabled, true);

        await act(async () => settle(new Error('still failing')));
        assert.equal(screen.getByRole('button', {name: 'Retry'}).disabled, false);
    });
});
