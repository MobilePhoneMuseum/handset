import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import test from 'node:test';
import typescript from 'typescript';

const require = createRequire(import.meta.url);
const React = require('react');
const CountUp = require('react-countup');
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
const dom = new JSDOM('<!doctype html><html><body></body></html>', {
    pretendToBeVisual: true,
    url: 'http://localhost',
});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.MutationObserver = dom.window.MutationObserver;
Object.defineProperty(globalThis, 'navigator', {value: dom.window.navigator, configurable: true});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let nextAnimationFrameId = 0;
const animationFrames = new Map();
const requestAnimationFrame = (callback) => {
    const id = ++nextAnimationFrameId;
    animationFrames.set(id, callback);
    return id;
};
const cancelAnimationFrame = (id) => animationFrames.delete(id);
globalThis.requestAnimationFrame = dom.window.requestAnimationFrame = requestAnimationFrame;
globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame = cancelAnimationFrame;
let prefersReducedMotion = false;
const reducedMotionListeners = new Set();
dom.window.matchMedia = (media) => ({
    get matches() {
        return media === '(prefers-reduced-motion: reduce)' && prefersReducedMotion;
    },
    media,
    onchange: null,
    addEventListener: (event, listener) => {
        if (event === 'change') reducedMotionListeners.add(listener);
    },
    removeEventListener: (event, listener) => {
        if (event === 'change') reducedMotionListeners.delete(listener);
    },
});

const {act, cleanup, render, screen, within} = await import('@testing-library/react');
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
const PackageIcon = {name: 'asset-icon'};
const LandPlotIcon = {name: 'location-icon'};
const HugeiconsIcon = ({icon, className, ...props}) => React.createElement('span', {
    'data-icon': icon.name,
    className,
    ...props,
});
const MockLink = ({children, ...props}) => React.createElement('a', props, children);
MockLink.displayName = 'MockLink';
const countCardModule = {exports: {}};

new Function('require', 'module', 'exports', compiledCountCard)(
    (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier === 'react-countup') return CountUp;
        if (specifier === 'next/link') return MockLink;
        if (specifier === '@hugeicons/react') return {HugeiconsIcon};
        if (specifier === '@/components/ui/card') return {Card, CardContent, CardDescription};
        if (specifier === './ui/skeleton') {
            return {Skeleton: (props) => React.createElement('div', {'data-slot': 'skeleton', ...props})};
        }
        if (specifier === '@/lib/utils') return {cn: (...classes) => classes.filter(Boolean).join(' ')};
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
const operationCounts = {ProductCount: 'product', ModelCount: 'model', AssetCount: 'asset', LocationCount: 'location'};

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
                    return queryResults[operationCounts[operation.name.value]];
                },
            };
        }
        if (specifier === '@/app/home-fonts') return {galanoGrotesque: {className: 'galano'}};
        if (specifier === '@/lib/auth/auth-client') return {
            useSession: () => ({
                data: currentSession,
                isPending: sessionPending
            })
        };
        if (specifier === '@/components/count-card') return {CountCard};
        if (specifier === '@/components/ui/kbd') {
            return {
                Kbd: ({children}) => React.createElement('kbd', null, children),
                KbdGroup: ({children, ...props}) => React.createElement('kbd', props, children),
            };
        }
        if (specifier === '@/components/ui/button') {
            // Mirrors Base UI: a render element replaces the <button>, keeping the button's props and children.
            const MockButton = ({children, render, nativeButton, ...props}) => render
                ? React.cloneElement(render, {...props, 'data-native-button': String(nativeButton)}, children)
                : React.createElement('button', props, children);
            MockButton.displayName = 'MockButton';
            return {Button: MockButton};
        }
        if (specifier === '@/components/ui/button-group') {
            return {
                ButtonGroup: ({children, ...props}) => React.createElement('div', {role: 'group', ...props}, children),
                ButtonGroupText: ({children, ...props}) => React.createElement('div', props, children),
            };
        }
        if (specifier === 'next/link') return MockLink;
        if (specifier === '@hugeicons/react') return {HugeiconsIcon};
        if (specifier === '@hugeicons/core-free-icons') return {
            UserIcon: {},
            QrCodeScanIcon: {},
            PlusSignCircleIcon: {},
            Contact02Icon,
            FlipPhoneIcon,
            PackageIcon,
            LandPlotIcon,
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
const librarian = {user: {id: 'librarian'}};
const labels = ['Products', 'Models', 'Assets', 'Locations'];
const fields = {
    product: 'product_aggregated',
    model: 'model_aggregated',
    asset: 'asset_aggregated',
    location: 'archive_location_aggregated'
};

const loaded = (name, id) => ({data: {[fields[name]]: [{count: {id}}]}, loading: false});
const loading = {data: undefined, loading: true};

// Each count's result; any not given are still loading.
function renderHomeHero(session, results = {}, pending = false) {
    currentSession = session;
    sessionPending = pending;
    queryResults = {product: loading, model: loading, asset: loading, location: loading, ...results};
    queryCalls = [];
    return render(React.createElement(HomeHero));
}

function rerenderHomeHero(view, results) {
    queryResults = {...queryResults, ...results};
    view.rerender(React.createElement(HomeHero));
}

function cardOf(label) {
    return [...document.querySelectorAll('[data-slot="card"]')]
        .find((card) => card.querySelector('[data-slot="card-description"]').textContent.endsWith(label));
}

/** What a count card announces: its count, loading or unavailable message, or null while it animates. */
function statusOf(label) {
    return cardOf(label).querySelector('[role="status"]')?.textContent ?? null;
}

function advanceAnimations(timestamp) {
    act(() => {
        const callbacks = [...animationFrames.values()];
        animationFrames.clear();
        callbacks.forEach((callback) => callback(timestamp));
    });
}

function completeAnimations() {
    advanceAnimations(1);
    advanceAnimations(1001);
    advanceAnimations(2001);
    advanceAnimations(3001);
}

function setReducedMotion(value) {
    prefersReducedMotion = value;
    act(() => [...reducedMotionListeners].forEach((listener) => listener()));
}

test('shows the site logo alongside the hero heading', () => {
    renderHomeHero(null);

    const heading = screen.getByRole('heading', {name: 'Handset'});
    const icon = heading.querySelector('[data-slot="site-logo"]');

    assert.ok(icon);
    assert.equal(icon.getAttribute('aria-hidden'), 'true');
    assert.ok(icon.classList.contains('size-[1em]'));
    assert.ok(heading.classList.contains('flex'));
    assert.ok(heading.classList.contains('whitespace-nowrap'));
    assert.ok(heading.classList.contains('text-[min(16cqw,6rem)]'));
    cleanup();
});

test('shows no counts or quick actions to signed-out visitors', () => {
    renderHomeHero(null);

    assert.equal(queryCalls.length, 0);
    assert.equal(screen.queryByRole('status'), null);
    assert.equal(screen.queryByRole('link', {name: /Quick Scan/}), null);
    cleanup();
});

test('shows count-sized placeholders while loading, and requests fresh, unfiltered aggregate counts', () => {
    renderHomeHero(librarian);

    assert.deepEqual(labels.map(statusOf), [
        'Loading product count',
        'Loading model count',
        'Loading asset count',
        'Loading location count',
    ]);
    assert.equal(document.querySelectorAll('[data-slot="skeleton"]').length, 4);
    // Skeletons are divs: inside a p (or span) the browser reshapes the markup and hydration fails.
    assert.equal(document.querySelector('p [data-slot="skeleton"], span [data-slot="skeleton"]'), null);
    assert.deepEqual(
        labels.map((label) => cardOf(label).querySelector('[data-icon]')?.getAttribute('data-icon')),
        ['product-icon', 'model-icon', 'asset-icon', 'location-icon'],
    );
    assert.equal(queryCalls.length, 4);
    for (const [query, options] of queryCalls) {
        assert.equal(options.fetchPolicy, 'network-only');
        const selection = parse(print(query)).definitions[0].selectionSet.selections[0];
        assert.deepEqual(selection.arguments, []);
    }
    assert.deepEqual(queryCalls.map(([query]) => parse(print(query)).definitions[0].name.value),
        ['ProductCount', 'ModelCount', 'AssetCount', 'LocationCount']);
    cleanup();
});

test('displays every returned count, including zero', () => {
    renderHomeHero(librarian, {
        product: loaded('product', 1234),
        asset: loaded('asset', 7),
        location: loaded('location', 3),
        model: loaded('model', 56),
    });

    const visualCount = (label) => cardOf(label).querySelector('.font-nokia-fc22 [aria-hidden="true"], p.font-nokia-fc22');
    assert.deepEqual(labels.map((label) => visualCount(label).textContent), ['0', '0', '0', '0']);
    completeAnimations();
    assert.deepEqual(labels.map(statusOf), ['1,234', '56', '7', '3']);
    assert.deepEqual(labels.map((label) => visualCount(label).textContent), ['1,234', '56', '7', '3']);
    assert.ok(labels.every((label) => visualCount(label).getAttribute('aria-hidden') === 'true'));
    cleanup();

    renderHomeHero(librarian, {
        product: loaded('product', 0),
        asset: loaded('asset', 0),
        location: loaded('location', 0),
        model: loaded('model', 0),
    });
    assert.deepEqual(labels.map(statusOf), ['0', '0', '0', '0']);
    cleanup();
});

test('leads with Products and Models, with Assets and Locations as one-line counts in the row below', () => {
    renderHomeHero(librarian, {
        product: loaded('product', 1),
        model: loaded('model', 2),
        asset: loaded('asset', 3),
        location: loaded('location', 4),
    });
    completeAnimations();

    const row = (label) => cardOf(label).closest('.flex-wrap');
    assert.equal(row('Products'), row('Models'));
    assert.equal(row('Assets'), row('Locations'));
    assert.notEqual(row('Products'), row('Assets'));
    assert.equal(row('Products').compareDocumentPosition(row('Assets')) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING,
        dom.window.Node.DOCUMENT_POSITION_FOLLOWING);

    // The rows share one column, so they are spaced by its gap rather than by margins of their own.
    assert.equal(row('Products').parentElement, row('Assets').parentElement);
    assert.match(row('Products').parentElement.className, /flex-col/);
    assert.doesNotMatch(row('Assets').className, /\bmt-/);

    assert.match(cardOf('Products').querySelector('p.font-nokia-fc22').className, /text-4xl/);
    for (const label of ['Assets', 'Locations']) {
        const description = cardOf(label).querySelector('[data-slot="card-description"]');
        assert.ok(description.querySelector('.font-nokia-fc22'), `${label}: the count is in line with its label`);
        assert.equal(cardOf(label).querySelector('p.font-nokia-fc22'), null);
    }
    const assets = cardOf('Assets').querySelector('[data-slot="card-description"]');
    assert.equal(assets.querySelector('.font-nokia-fc22 [aria-hidden="true"]').textContent, '3');
    assert.equal(assets.querySelector('[role="status"]').textContent, '3');
    cleanup();
});

test('links each count with a list to that list', () => {
    renderHomeHero(librarian, {product: loaded('product', 1), model: loaded('model', 2)});

    for (const [label, href] of [['Products', '/products'], ['Assets', '/assets'], ['Locations', '/locations']]) {
        assert.equal(cardOf(label).closest('a')?.getAttribute('href'), href, label);
    }
    assert.equal(cardOf('Models').closest('a'), null, 'models have no list page');
    cleanup();
});

test('offers Quick Scan, with its shortcut, and New Product to librarians', () => {
    renderHomeHero(librarian);

    const quickScan = screen.getByRole('link', {name: /Quick Scan/});
    assert.equal(quickScan.getAttribute('href'), '/quick-scan');
    assert.equal(quickScan.querySelector('kbd[aria-hidden="true"]').textContent, 'GS');
    const group = screen.getByRole('group', {name: 'Create new'});
    assert.equal(within(group).getByRole('link', {name: 'Product'}).getAttribute('href'), '/products/new');
    assert.equal(within(group).getByRole('link', {name: 'Asset'}).getAttribute('href'), '/assets/new');
    cleanup();
});

test('animates each count when its query resolves independently', () => {
    const view = renderHomeHero(librarian, {model: loaded('model', 56)});

    completeAnimations();
    assert.equal(statusOf('Products'), 'Loading product count');
    assert.equal(statusOf('Models'), '56');

    rerenderHomeHero(view, {product: loaded('product', 1234)});
    assert.equal(statusOf('Products'), null, 'nothing is announced while it counts up');
    completeAnimations();
    assert.equal(statusOf('Products'), '1,234');
    cleanup();
});

test('skips animation and displays final values when reduced motion is preferred', () => {
    setReducedMotion(true);
    renderHomeHero(librarian, {product: loaded('product', 1234), model: loaded('model', 0)});

    assert.equal(statusOf('Products'), '1,234');
    assert.equal(statusOf('Models'), '0');
    assert.equal(animationFrames.size, 0);
    cleanup();
    setReducedMotion(false);
});

test('announces final counts only after animations finish', () => {
    renderHomeHero(librarian, {product: loaded('product', 1234), model: loaded('model', 56)});

    assert.equal(statusOf('Products'), null);
    assert.equal(statusOf('Models'), null);
    advanceAnimations(1);
    advanceAnimations(1001);
    assert.equal(statusOf('Models'), '56');
    assert.equal(statusOf('Products'), null);
    advanceAnimations(2001);
    advanceAnimations(3001);
    assert.equal(statusOf('Products'), '1,234');
    cleanup();
});

test('shows unavailable states independently for query errors or missing aggregate counts', () => {
    renderHomeHero(librarian, {
        product: {data: undefined, loading: false, error: new Error('Forbidden')},
        asset: {data: {asset_aggregated: [{count: {id: null}}]}, loading: false},
        model: loaded('model', 42),
    });
    completeAnimations();
    assert.equal(statusOf('Products'), 'Product count unavailable');
    assert.equal(statusOf('Assets'), 'Asset count unavailable');
    assert.equal(statusOf('Models'), '42');
    cleanup();
});

test('renders a single h1, with the tagline as a paragraph', () => {
    renderHomeHero(null);

    const headings = document.querySelectorAll('h1');
    assert.equal(headings.length, 1);
    assert.equal(headings[0].textContent, 'Handset');
    assert.equal(screen.getByText(/A suite of tools for the/).tagName, 'P');
    cleanup();
});

test('renders the log in call to action as one link, not a button nested in a link', () => {
    renderHomeHero(null);

    const link = screen.getByRole('link', {name: 'Librarian Log In'});
    assert.equal(link.getAttribute('href'), '/login');
    assert.equal(link.getAttribute('data-native-button'), 'false');
    assert.equal(link.querySelector('button'), null);
    assert.equal(screen.queryByRole('button'), null);
    cleanup();
});

test('offers no log in until the session is known', () => {
    renderHomeHero(null, {}, true);

    assert.equal(screen.queryByRole('link', {name: 'Librarian Log In'}), null);
    cleanup();
});
