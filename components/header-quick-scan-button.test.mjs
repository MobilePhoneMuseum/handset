import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import typescript from 'typescript';
import {renderToStaticMarkup} from 'react-dom/server';

const require = createRequire(import.meta.url);
const React = require('react');
const source = await readFile(new URL('./header-quick-scan-button.tsx', import.meta.url), 'utf8');
const compiled = typescript.transpileModule(source, {
    compilerOptions: {
        esModuleInterop: true,
        jsx: typescript.JsxEmit.ReactJSX,
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020,
    },
}).outputText;

let session;
let pathname;
const componentModule = {exports: {}};
new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier === 'next/link') {
            return {
                __esModule: true,
                default: ({href, children, ...props}) => React.createElement('a', {href, ...props}, children)
            };
        }
        if (specifier === 'next/navigation') return {usePathname: () => pathname};
        if (specifier === '@hugeicons/react') return {HugeiconsIcon: () => null};
        if (specifier === '@hugeicons/core-free-icons') return {QrCodeScanIcon: {}};
        if (specifier === '@/components/ui/button') {
            // Mirrors Base UI: a render element replaces the <button>, keeping the button's props and children.
            return {
                Button: ({children, render, className}) => React.cloneElement(render, {className}, children),
            };
        }
        if (specifier === '@/lib/auth/auth-client') return {useSession: () => ({data: session})};
        throw new Error(`Unexpected dependency: ${specifier}`);
    },
    componentModule,
    componentModule.exports,
);

const {HeaderQuickScanButton} = componentModule.exports;
const markup = () => renderToStaticMarkup(React.createElement(HeaderQuickScanButton));

test('links logged-in librarians to Quick Scan, on phones only', () => {
    session = {user: {id: 'librarian'}};
    pathname = '/products';
    assert.equal(markup(), '<a href="/quick-scan" class="-mr-2 md:hidden">Scan</a>');
});

test('is hidden for visitors, and where scanning already happens', () => {
    session = null;
    pathname = '/products';
    assert.equal(markup(), '');

    session = {user: {id: 'librarian'}};
    for (pathname of ['/quick-scan', '/location/20/audit']) assert.equal(markup(), '', pathname);
});
