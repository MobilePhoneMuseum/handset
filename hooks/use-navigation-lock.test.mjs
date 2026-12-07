import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, beforeEach, describe, it} from 'node:test';
import typescript from 'typescript';

const require = createRequire(import.meta.url);
const React = require('react');
const source = await readFile(new URL('./use-navigation-lock.ts', import.meta.url), 'utf8');
const compiled = typescript.transpileModule(source, {
    compilerOptions: {
        esModuleInterop: true,
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020,
    },
}).outputText;
const dom = new JSDOM('<!doctype html><html><body></body></html>', {url: 'http://localhost/location/20/audit'});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.MutationObserver = dom.window.MutationObserver;
Object.defineProperty(globalThis, 'navigator', {value: dom.window.navigator, configurable: true});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const {act, cleanup, fireEvent, render, screen} = await import('@testing-library/react');
let replaceCalls;
let pushCalls;
let linkClicks;

// Counts clicks that got past the lock, and stops jsdom trying to follow them.
document.addEventListener('click', (event) => {
    if (event.target.closest('a')) linkClicks.push(event.target.textContent);
    event.preventDefault();
});

const hookModule = {exports: {}};
new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'next/navigation') {
            return {
                useRouter: () => ({
                    replace: (href) => replaceCalls.push(href),
                    push: (href) => pushCalls.push(href),
                }),
            };
        }
        throw new Error(`Unexpected dependency: ${specifier}`);
    },
    hookModule,
    hookModule.exports,
);

const {useNavigationLock} = hookModule.exports;
let lock;

function Harness({active = true, guardBack}) {
    lock = useNavigationLock(active, '/location/20', {guardBack});
    return React.createElement('div', null,
        React.createElement('a', {href: '/products'}, 'Products'),
        React.createElement('a', {href: '/products', target: '_blank'}, 'New tab'),
        React.createElement('a', {href: 'https://example.com/'}, 'Elsewhere'),
        React.createElement('a', {href: '#top'}, 'Top'),
        React.createElement('span', null, lock.leavePending ? 'Asking' : 'Idle'),
    );
}

function click(name, init) {
    fireEvent.click(screen.getByRole('link', {name}), init);
}

describe('useNavigationLock', {concurrency: false}, () => {
    beforeEach(() => {
        replaceCalls = [];
        pushCalls = [];
        linkClicks = [];
        window.history.replaceState(null, '', '/location/20/audit');
    });

    afterEach(() => cleanup());

    it('adds one history entry to catch Back', () => {
        const length = window.history.length;
        render(React.createElement(Harness));
        assert.equal(window.history.length, length + 1);
        assert.equal(window.history.state.__navigationLock, true);
    });

    it('stops in-app links and asks first', () => {
        render(React.createElement(Harness));
        click('Products');
        assert.deepEqual(linkClicks, []);
        assert.ok(screen.getByText('Asking'));

        act(() => lock.stay());
        assert.ok(screen.getByText('Idle'));
        assert.deepEqual(replaceCalls, []);
    });

    it('goes to the clicked link once leaving is confirmed, and stops asking', () => {
        render(React.createElement(Harness));
        click('Products');
        act(() => lock.leave());
        assert.deepEqual(replaceCalls, ['/products']);

        click('Products');
        assert.deepEqual(linkClicks, ['Products']);
        assert.ok(screen.getByText('Idle'));
    });

    it('lets new tabs, modifier clicks, other sites and same-page links through', () => {
        render(React.createElement(Harness));
        click('New tab');
        click('Products', {metaKey: true});
        click('Products', {ctrlKey: true});
        click('Elsewhere');
        click('Top');
        assert.deepEqual(linkClicks, ['New tab', 'Products', 'Products', 'Elsewhere', 'Top']);
        assert.ok(screen.getByText('Idle'));
    });

    it('puts the lock entry back and asks when Back leaves it', () => {
        render(React.createElement(Harness));
        window.history.replaceState(null, '');
        act(() => {
            window.dispatchEvent(new window.PopStateEvent('popstate', {state: null}));
        });
        assert.ok(screen.getByText('Asking'));
        assert.equal(window.history.state.__navigationLock, true);
    });

    it('asks before a programmatic leave, and releases without asking', () => {
        render(React.createElement(Harness));
        act(() => lock.requestLeave('/location/20'));
        assert.ok(screen.getByText('Asking'));
        act(() => lock.stay());

        act(() => lock.release('/location/20'));
        assert.deepEqual(replaceCalls, ['/location/20']);
        click('Products');
        assert.deepEqual(linkClicks, ['Products']);
        assert.ok(screen.getByText('Idle'));
    });

    it('blocks unloading only while locked', () => {
        const {rerender} = render(React.createElement(Harness));
        const event = new window.Event('beforeunload', {cancelable: true});
        window.dispatchEvent(event);
        assert.equal(event.defaultPrevented, true);

        rerender(React.createElement(Harness, {active: false}));
        const after = new window.Event('beforeunload', {cancelable: true});
        window.dispatchEvent(after);
        assert.equal(after.defaultPrevented, false);
    });

    it('can leave Back alone, adding no history entry and leaving by push', () => {
        const length = window.history.length;
        render(React.createElement(Harness, {guardBack: false}));
        assert.equal(window.history.length, length);
        assert.equal(window.history.state?.__navigationLock, undefined);

        click('Products');
        assert.equal(screen.getByText('Asking').textContent, 'Asking');
        act(() => lock.leave());
        assert.deepEqual(pushCalls, ['/products']);
        assert.deepEqual(replaceCalls, []);
    });
});
