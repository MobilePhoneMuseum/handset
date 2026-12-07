import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, test} from 'node:test';
import typescript from 'typescript';

const dom = new JSDOM('<!doctype html><html><body></body></html>', {url: 'http://localhost'});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.MutationObserver = dom.window.MutationObserver;
globalThis.localStorage = dom.window.localStorage;
Object.defineProperty(globalThis, 'navigator', {value: dom.window.navigator, configurable: true});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const require = createRequire(import.meta.url);
const React = require('react');
const {act, cleanup, renderHook} = await import('@testing-library/react');
const source = await readFile(new URL('./use-local-configuration.ts', import.meta.url), 'utf8');
const compiled = typescript.transpileModule(source, {
    compilerOptions: {
        esModuleInterop: true,
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020,
    },
}).outputText;
const hookModule = {exports: {}};
new Function('require', 'module', 'exports', compiled)(
    (specifier) => specifier === '@/lib/printer/types'
        ? {LABEL_SIZES: ['small_50x20', 'small_45x20', 'medium_70x30']}
        : require(specifier),
    hookModule,
    hookModule.exports,
);

const {
    getLabelAutoprint,
    getLabelSize,
    getLastLocation,
    setLastLocation,
    useCurrentLabelSize,
    useLabelAutoprint,
    useLabelAutoprintEnabled,
    useAuditMarkImeiScans,
    useAuditMarkImeiScansEnabled,
    useLabelSize,
} = hookModule.exports;
const storageKey = 'LABEL_AUTOPRINT';
const localStorageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
const windowLocalStorageDescriptor = Object.getOwnPropertyDescriptor(dom.window, 'localStorage');

afterEach(() => {
    cleanup();
    Object.defineProperty(globalThis, 'localStorage', localStorageDescriptor);
    if (windowLocalStorageDescriptor) {
        Object.defineProperty(dom.window, 'localStorage', windowLocalStorageDescriptor);
    } else {
        delete dom.window.localStorage;
    }
    dom.window.localStorage.clear();
});

test('defaults to false when no browser value exists', () => {
    const {result} = renderHook(() => useLabelAutoprint());

    assert.equal(result.current[0], false);
    assert.equal(dom.window.localStorage.getItem(storageKey), null);
});

test('reads the current stored boolean and rejects invalid values', () => {
    assert.equal(getLabelAutoprint(), false);
    dom.window.localStorage.setItem(storageKey, 'true');
    assert.equal(getLabelAutoprint(), true);
    dom.window.localStorage.setItem(storageKey, 'false');
    assert.equal(getLabelAutoprint(), false);

    for (const storedValue of ['{malformed', '"true"', '1', 'null', '{}']) {
        dom.window.localStorage.setItem(storageKey, storedValue);
        assert.equal(getLabelAutoprint(), false, `stored value ${storedValue} should be rejected`);
    }
});

test('returns false when local storage is unavailable to the current-value reader', () => {
    Object.defineProperty(dom.window, 'localStorage', {
        configurable: true,
        get() {
            throw new Error('Storage access is blocked');
        },
    });

    assert.equal(getLabelAutoprint(), false);
});

test('notifies subscribers when the setting changes through the hook setter or a storage event', () => {
    const {result} = renderHook(() => useLabelAutoprintEnabled());
    assert.equal(result.current, false);

    const [, setLabelAutoprint] = renderHook(() => useLabelAutoprint()).result.current;
    act(() => setLabelAutoprint(true));
    assert.equal(result.current, true);

    dom.window.localStorage.setItem(storageKey, 'false');
    act(() => {
        dom.window.dispatchEvent(new dom.window.StorageEvent('storage', {key: storageKey, newValue: 'false'}));
    });
    assert.equal(result.current, false);
});

test('uses a disabled server snapshot and restores the stored value after hydration', async () => {
    const {renderToString} = require('react-dom/server');
    const {hydrateRoot} = require('react-dom/client');
    dom.window.localStorage.setItem(storageKey, 'true');

    function ConfigurationValue() {
        return React.createElement('span', null, String(useLabelAutoprintEnabled()));
    }

    const markup = renderToString(React.createElement(ConfigurationValue));
    assert.match(markup, />false</);

    const container = dom.window.document.createElement('div');
    container.innerHTML = markup;
    await act(async () => {
        hydrateRoot(container, React.createElement(ConfigurationValue));
    });
    assert.equal(container.textContent, 'true');
});

test('persists true and false values and restores them after remount', () => {
    const firstRender = renderHook(() => useLabelAutoprint());

    act(() => firstRender.result.current[1](true));
    assert.equal(firstRender.result.current[0], true);
    assert.equal(dom.window.localStorage.getItem(storageKey), 'true');
    firstRender.unmount();

    const secondRender = renderHook(() => useLabelAutoprint());
    assert.equal(secondRender.result.current[0], true);
    act(() => secondRender.result.current[1](false));
    assert.equal(secondRender.result.current[0], false);
    assert.equal(dom.window.localStorage.getItem(storageKey), 'false');
    secondRender.unmount();

    const thirdRender = renderHook(() => useLabelAutoprint());
    assert.equal(thirdRender.result.current[0], false);
});

test('falls back to false for malformed and non-boolean stored values', () => {
    for (const storedValue of ['{malformed', '"true"', '1', 'null', '{}']) {
        dom.window.localStorage.setItem(storageKey, storedValue);
        const {result, unmount} = renderHook(() => useLabelAutoprint());

        assert.equal(result.current[0], false, `stored value ${storedValue} should be rejected`);
        unmount();
        dom.window.localStorage.clear();
    }
});

test('does not crash or change the displayed value when browser storage is blocked', () => {
    Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        get() {
            throw new Error('Storage access is blocked');
        },
    });

    const {result} = renderHook(() => useLabelAutoprint());
    assert.equal(result.current[0], false);
    act(() => result.current[1](true));
    assert.equal(result.current[0], false);
});

test('keeps the last stored value displayed when a storage write fails', () => {
    dom.window.localStorage.setItem(storageKey, 'true');
    Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: {
            getItem: (key) => dom.window.localStorage.getItem(key),
            setItem: () => {
                throw new Error('Storage write is blocked');
            },
            removeItem: (key) => dom.window.localStorage.removeItem(key),
        },
    });

    const {result} = renderHook(() => useLabelAutoprint());
    assert.equal(result.current[0], true);
    act(() => result.current[1](false));
    assert.equal(result.current[0], true);
    assert.equal(dom.window.localStorage.getItem(storageKey), 'true');
});
test('label size defaults to 50x20 and rejects unknown or malformed stored values', () => {
    assert.equal(getLabelSize(), 'small_50x20');
    dom.window.localStorage.setItem('LABEL_SIZE', '"medium_70x30"');
    assert.equal(getLabelSize(), 'medium_70x30');

    for (const storedValue of ['{malformed', 'medium_70x30', '"small_47x20"', '1', 'null', 'true']) {
        dom.window.localStorage.setItem('LABEL_SIZE', storedValue);
        assert.equal(getLabelSize(), 'small_50x20', `stored value ${storedValue} should be rejected`);
        const {result, unmount} = renderHook(() => useLabelSize());
        assert.equal(result.current[0], 'small_50x20', `stored value ${storedValue} should be rejected`);
        unmount();
    }
});

test('persists the label size and notifies subscribers', () => {
    const current = renderHook(() => useCurrentLabelSize());
    const setting = renderHook(() => useLabelSize());
    assert.equal(current.result.current, 'small_50x20');

    act(() => setting.result.current[1]('small_45x20'));
    assert.equal(setting.result.current[0], 'small_45x20');
    assert.equal(current.result.current, 'small_45x20');
    assert.equal(dom.window.localStorage.getItem('LABEL_SIZE'), '"small_45x20"');
    assert.equal(getLabelSize(), 'small_45x20');

    dom.window.localStorage.setItem('LABEL_SIZE', '"medium_70x30"');
    act(() => {
        dom.window.dispatchEvent(new dom.window.StorageEvent('storage', {
            key: 'LABEL_SIZE',
            newValue: '"medium_70x30"'
        }));
    });
    assert.equal(current.result.current, 'medium_70x30');
});

test('label size and autoprint settings are stored independently', () => {
    const autoprint = renderHook(() => useLabelAutoprintEnabled());
    const setting = renderHook(() => useLabelSize());

    act(() => setting.result.current[1]('medium_70x30'));
    assert.equal(autoprint.result.current, false);
    assert.equal(dom.window.localStorage.getItem(storageKey), null);
});

test('stores the Audit Mode IMEI marking option separately, defaulting to off', () => {
    const {result: setting} = renderHook(() => useAuditMarkImeiScans());
    const {result: enabled} = renderHook(() => useAuditMarkImeiScansEnabled());
    assert.equal(setting.current[0], false);
    assert.equal(enabled.current, false);

    act(() => setting.current[1](true));
    assert.equal(window.localStorage.getItem('AUDIT_MARK_IMEI_SCANS'), 'true');
    assert.equal(enabled.current, true);
    assert.equal(window.localStorage.getItem(storageKey), null);
});

test('remembers the last location and rejects invalid stored values', () => {
    const shelf = {id: '9', name: 'Shelf 9', slug: 'shelf-9', type: 'shelf'};
    assert.equal(getLastLocation(), null);

    setLastLocation(shelf);
    assert.deepEqual(getLastLocation(), shelf);
    assert.deepEqual(JSON.parse(dom.window.localStorage.getItem('LAST_LOCATION')), shelf);

    dom.window.localStorage.setItem('LAST_LOCATION', JSON.stringify({id: ''}));
    assert.equal(getLastLocation(), null);
    dom.window.localStorage.setItem('LAST_LOCATION', JSON.stringify({name: 'No ID'}));
    assert.equal(getLastLocation(), null);
    dom.window.localStorage.setItem('LAST_LOCATION', '{broken');
    assert.equal(getLastLocation(), null);

    setLastLocation(shelf);
    setLastLocation(null);
    assert.equal(getLastLocation(), null);
});
