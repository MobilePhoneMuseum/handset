import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import typescript from 'typescript';

const require = createRequire(import.meta.url);
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const source = await readFile(new URL('./nav-archive.tsx', import.meta.url), 'utf8');
const compiled = typescript.transpileModule(source, {
    compilerOptions: {
        esModuleInterop: true,
        jsx: typescript.JsxEmit.ReactJSX,
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020,
    },
}).outputText;

let currentPathname;
const passThrough = (tag) => {
    const PassThrough = ({children}) => React.createElement(tag, null, children);
    PassThrough.displayName = `Mock(${tag})`;
    return PassThrough;
};
// Mirrors the Base UI render prop: the render element replaces the default <button>.
const SidebarMenuButton = ({render, isActive, tooltip, children}) => React.cloneElement(render, {
    'data-active': isActive ? '' : undefined,
    'data-tooltip': tooltip,
}, children);
let sessionState = {data: {user: {id: 'librarian'}}, isPending: false};
const componentModule = {exports: {}};

new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier === '@/components/ui/sidebar') return {
            SidebarGroup: passThrough('div'),
            SidebarGroupContent: passThrough('div'),
            SidebarGroupLabel: passThrough('div'),
            SidebarMenu: passThrough('ul'),
            SidebarMenuItem: passThrough('li'),
            SidebarMenuButton,
        };
        if (specifier === '@hugeicons/react') return {HugeiconsIcon: () => null};
        if (specifier === '@hugeicons/core-free-icons') return {FlipPhoneIcon: {}, LandPlotIcon: {}};
        if (specifier === 'next/link') return {
            __esModule: true,
            default: ({href, children, ...props}) => React.createElement('a', {href, ...props}, children),
        };
        if (specifier === 'next/navigation') return {usePathname: () => currentPathname};
        if (specifier === '@/lib/auth/auth-client') return {useSession: () => sessionState};
        if (specifier === '@/components/nav-menu-skeleton') {
            return {NavMenuSkeleton: ({count, label}) => React.createElement('div', {'data-skeleton': count}, label)};
        }
        throw new Error(`Unexpected dependency: ${specifier}`);
    },
    componentModule,
    componentModule.exports,
);

const {NavArchive, isSectionActive} = componentModule.exports;

test('matches a section on its list page and its singular detail pages', () => {
    const products = ['/products', '/product'];
    assert.equal(isSectionActive('/products', products), true);
    assert.equal(isSectionActive('/products/new', products), true);
    assert.equal(isSectionActive('/product/123', products), true);
    assert.equal(isSectionActive('/productsearch', products), false);
    assert.equal(isSectionActive('/', products), false);
    assert.equal(isSectionActive('/location/1', products), false);
    assert.equal(isSectionActive(null, products), false);
});

test('renders each item as a single link and marks the current section active', () => {
    currentPathname = '/location/42/audit';
    const markup = renderToStaticMarkup(React.createElement(NavArchive));

    assert.doesNotMatch(markup, /<button/);
    assert.match(markup, /<a href="\/locations\/" data-active="" data-tooltip="Locations">/);
    assert.match(markup, /<a href="\/products\/" data-tooltip="Products">/);
});

test('links to Assets and marks it active on asset pages', () => {
    currentPathname = '/asset/7';
    const markup = renderToStaticMarkup(React.createElement(NavArchive));

    assert.match(markup, /<a href="\/assets\/" data-active="" data-tooltip="Assets">/);
    assert.match(markup, /<a href="\/products\/" data-tooltip="Products">/);
});

test('shows placeholders while the session loads', () => {
    sessionState = {data: null, isPending: true};
    const markup = renderToStaticMarkup(React.createElement(NavArchive));
    sessionState = {data: {user: {id: 'librarian'}}, isPending: false};

    assert.equal(markup, '<div data-skeleton="3">Archive Management</div>');
});
