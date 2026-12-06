import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import test from 'node:test';
import typescript from 'typescript';

const require = createRequire(import.meta.url);
const React = require('react');
const {parse, print} = require('graphql');
const source = await readFile(new URL('./home-hero.tsx', import.meta.url), 'utf8');
const countCardSource = await readFile(new URL('./count-card.tsx', import.meta.url), 'utf8');
const compiled = typescript.transpileModule(source, {
    compilerOptions: {
        esModuleInterop: true,
        jsx: typescript.JsxEmit.ReactJSX,
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020,
    },
}).outputText;
const compiledCountCard = typescript.transpileModule(countCardSource, {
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

const {cleanup, render, screen} = await import('@testing-library/react');
const Card = ({children, ...props}) => React.createElement('div', {'data-slot': 'card', ...props}, children);
const CardContent = ({
                         children,
                         ...props
                     }) => React.createElement('div', {'data-slot': 'card-content', ...props}, children);
const CardDescription = ({
                             children,
                             ...props
                         }) => React.createElement('div', {'data-slot': 'card-description', ...props}, children);
const FlipPhoneIcon = {name: 'product-icon'};
const Contact02Icon = {name: 'model-icon'};
const HugeiconsIcon = ({icon, className, ...props}) => React.createElement('span', {
    'data-icon': icon.name,
    className,
    ...props,
});
const countCardModule = {exports: {}};

new Function('require', 'module', 'exports', compiledCountCard)(
    (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier === '@hugeicons/react') return {HugeiconsIcon};
        if (specifier === '@/components/ui/card') return {Card, CardContent, CardDescription};
        if (specifier === './ui/spinner') {
            return {
                Spinner: ({className, ...props}) => React.createElement('span', {
                    'data-slot': 'spinner',
                    className,
                    role: 'status',
                    'aria-label': 'Loading',
                    ...props,
                }),
            };
        }
        throw new Error(`Unexpected CountCard dependency: ${specifier}`);
    },
    countCardModule,
    countCardModule.exports,
);
const {CountCard} = countCardModule.exports;
let sessionPending = false;
let currentSession;
let queryResults;
let queryCalls;
const componentModule = {exports: {}};

new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier === 'graphql') return {parse};
        if (specifier === '@apollo/client/react') {
            return {
                useQuery: (...args) => {
                    queryCalls.push(args);
                    const operation = args[0].definitions.find((definition) => definition.kind === 'OperationDefinition');
                    return queryResults[operation.name.value === 'ProductCount' ? 0 : 1];
                },
            };
        }
        if (specifier === '@/app/fonts') return {galanoGrotesque: {className: 'galano'}};
        if (specifier === '@/lib/auth/auth-client') return {
            useSession: () => ({
                data: currentSession,
                isPending: sessionPending
            })
        };
        if (specifier === '@/components/count-card') return {CountCard};
        if (specifier === '@/components/ui/button') {
            // Mirrors Base UI: a render element replaces the <button>, keeping the button's props and children.
            const MockButton = ({children, render, nativeButton, ...props}) => render
                ? React.cloneElement(render, {...props, 'data-native-button': String(nativeButton)}, children)
                : React.createElement('button', props, children);
            MockButton.displayName = 'MockButton';
            return {Button: MockButton};
        }
        if (specifier === 'next/link') {
            const MockLink = ({children, ...props}) => React.createElement('a', props, children);
            MockLink.displayName = 'MockLink';
            return MockLink;
        }
        if (specifier === '@hugeicons/react') return {HugeiconsIcon};
        if (specifier === '@hugeicons/core-free-icons') return {
            UserIcon: {},
            Contact02Icon,
            FlipPhoneIcon,
        };
        if (specifier === '@/components/app-env-badge') return {AppEnvBadge: () => null};
        if (specifier === '@/components/site-brand') return {
            SiteLogo: ({className}) => React.createElement('span', {
                'data-slot': 'site-logo',
                'aria-hidden': 'true',
                className
            }),
        };
        if (specifier === '@/components/app-db-badge') return {AppDbBadge: () => null};
        throw new Error(`Unexpected dependency: ${specifier}`);
    },
    componentModule,
    componentModule.exports,
);

const {default: HomeHero} = componentModule.exports;

function renderHomeHero(session, productResult, modelResult = productResult, pending = false) {
    currentSession = session;
    sessionPending = pending;
    queryResults = [productResult, modelResult];
    queryCalls = [];
    return render(React.createElement(HomeHero));
}

test('shows the site logo alongside the hero heading', () => {
    renderHomeHero(null, {data: undefined, loading: false});

    const heading = screen.getByRole('heading', {name: 'Handset'});
    const icon = heading.querySelector('[data-slot="site-logo"]');

    assert.ok(icon);
    assert.equal(icon.getAttribute('aria-hidden'), 'true');
    assert.ok(icon.classList.contains('size-[1em]'));
    assert.ok(heading.classList.contains('flex'));
    assert.ok(heading.classList.contains('items-center'));
    assert.ok(heading.classList.contains('justify-center'));
    assert.ok(heading.classList.contains('whitespace-nowrap'));
    assert.ok(heading.classList.contains('text-[min(16cqw,6rem)]'));
    cleanup();
});

test('skips the product count query for signed-out visitors', () => {
    renderHomeHero(null, {data: undefined, loading: false});

    assert.equal(queryCalls.length, 2);
    assert.equal(queryCalls[0][1].skip, true);
    assert.equal(queryCalls[1][1].skip, true);
    assert.equal(screen.queryByRole('status'), null);
    cleanup();
});

test('shows loading states and requests fresh, unfiltered aggregate counts', () => {
    renderHomeHero({user: {id: 'librarian'}}, {data: undefined, loading: true});

    assert.equal(screen.getAllByLabelText('Loading').length, 2);
    assert.ok(document.querySelector('[data-slot="card"]'));
    assert.equal(screen.getByText('Products').getAttribute('data-slot'), 'card-description');
    assert.equal(screen.getByText('Models').getAttribute('data-slot'), 'card-description');
    assert.equal(screen.getByText('Products').querySelector('[data-icon]')?.getAttribute('data-icon'), 'product-icon');
    assert.equal(screen.getByText('Models').querySelector('[data-icon]')?.getAttribute('data-icon'), 'model-icon');
    for (const [index, collection] of ['product', 'model'].entries()) {
        assert.equal(queryCalls[index][1].skip, false);
        assert.equal(queryCalls[index][1].fetchPolicy, 'network-only');
        const operation = parse(print(queryCalls[index][0])).definitions[0];
        assert.equal(operation.name.value, `${collection === 'product' ? 'Product' : 'Model'}Count`);
        assert.equal(operation.selectionSet.selections[0].name.value, `${collection}_aggregated`);
        assert.deepEqual(operation.selectionSet.selections[0].arguments, []);
    }
    cleanup();
});

test('displays both returned counts, including zero', () => {
    renderHomeHero({user: {id: 'librarian'}}, {
        data: {product_aggregated: [{count: {id: 1234}}]},
        loading: false,
    }, {
        data: {model_aggregated: [{count: {id: 56}}]},
        loading: false,
    });

    const counts = screen.getAllByRole('status');
    assert.deepEqual(counts.map((count) => count.textContent), ['1,234', '56']);
    assert.ok(counts.every((count) => count.classList.contains('font-nokia-fc22')));
    assert.equal(screen.getByText('Products').getAttribute('data-slot'), 'card-description');
    assert.equal(screen.getByText('Models').getAttribute('data-slot'), 'card-description');
    assert.ok(counts.every((count) => count.closest('[data-slot="card"]')));
    assert.equal(screen.getByText('Products').querySelector('[data-icon]')?.classList.contains('size-4'), true);
    assert.equal(screen.getByText('Models').querySelector('[data-icon]')?.classList.contains('size-4'), true);
    cleanup();
    renderHomeHero({user: {id: 'librarian'}}, {
        data: {product_aggregated: [{count: {id: 0}}]},
        loading: false,
    }, {
        data: {model_aggregated: [{count: {id: 0}}]},
        loading: false,
    });
    assert.deepEqual(screen.getAllByRole('status').map((count) => count.textContent), ['0', '0']);
    assert.ok(screen.getAllByRole('status').every((count) => count.classList.contains('font-nokia-fc22')));
    assert.equal(screen.getByText('Products').getAttribute('data-slot'), 'card-description');
    assert.equal(screen.getByText('Models').getAttribute('data-slot'), 'card-description');
    cleanup();
});

test('shows unavailable states independently for query errors or missing aggregate counts', () => {
    renderHomeHero({user: {id: 'librarian'}},
        {data: undefined, loading: false, error: new Error('Forbidden')},
        {data: {model_aggregated: [{count: {id: 42}}]}, loading: false});
    assert.deepEqual(screen.getAllByRole('status').map((status) => status.textContent), ['Product count unavailable', '42']);

    cleanup();
    renderHomeHero({user: {id: 'librarian'}},
        {data: {product_aggregated: [{count: {id: 7}}]}, loading: false},
        {data: undefined, loading: false, error: new Error('Forbidden')});
    assert.deepEqual(screen.getAllByRole('status').map((status) => status.textContent), ['7', 'Model count unavailable']);

    cleanup();
    renderHomeHero({user: {id: 'librarian'}},
        {data: {product_aggregated: [{count: {id: null}}]}, loading: false},
        {data: {model_aggregated: [{count: {id: null}}]}, loading: false});
    assert.deepEqual(screen.getAllByRole('status').map((status) => status.textContent), [
        'Product count unavailable',
        'Model count unavailable',
    ]);
    cleanup();
});
test('renders a single h1, with the tagline as a paragraph', () => {
    renderHomeHero(null, {data: undefined, loading: false});

    const headings = document.querySelectorAll('h1');
    assert.equal(headings.length, 1);
    assert.equal(headings[0].textContent, 'Handset');
    assert.equal(screen.getByText(/A suite of tools for the/).tagName, 'P');
    cleanup();
});

test('renders the log in call to action as one link, not a button nested in a link', () => {
    renderHomeHero(null, {data: undefined, loading: false});

    const link = screen.getByRole('link', {name: 'Librarian Log In'});
    assert.equal(link.getAttribute('href'), '/login');
    assert.equal(link.getAttribute('data-native-button'), 'false');
    assert.equal(link.querySelector('button'), null);
    assert.equal(screen.queryByRole('button'), null);
    cleanup();
});

test('offers no log in until the session is known', () => {
    renderHomeHero(null, {data: undefined, loading: false}, undefined, true);

    assert.equal(screen.queryByRole('link', {name: 'Librarian Log In'}), null);
    cleanup();
});
