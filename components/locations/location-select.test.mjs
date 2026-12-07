import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, beforeEach, describe, it} from 'node:test';
import typescript from 'typescript';
import {createFakeEntityCombobox} from '../entity-combobox-test-support.mjs';

const require = createRequire(import.meta.url);
const React = require('react');
const transpile = async (path) => typescript.transpileModule(await readFile(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: {
        esModuleInterop: true,
        jsx: typescript.JsxEmit.ReactJSX,
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020,
    },
}).outputText;
const compiled = await transpile('./location-select.tsx');
const dom = new JSDOM('<!doctype html><html><body></body></html>', {url: 'http://localhost'});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.Node = dom.window.Node;
globalThis.MutationObserver = dom.window.MutationObserver;
Object.defineProperty(globalThis, 'navigator', {value: dom.window.navigator, configurable: true});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const {act, cleanup, fireEvent, render, screen} = await import('@testing-library/react');
const SEARCH_LOCATIONS = {name: 'search-locations'};
const queryCalls = [];
const changes = [];
const lookups = [];
let response;
let lookupResult;

const shelf = {id: '9', name: 'Shelf 9', slug: 'shelf-9', type: 'shelf', location: {id: '2', name: 'Store Room'}};
const unnamed = {id: '10', name: null, slug: null, type: null, location: null};

const MockInput = React.forwardRef(function MockInput(props, ref) {
    return React.createElement('input', {...props, ref});
});


const FakeEntityCombobox = createFakeEntityCombobox(React);

const componentModule = {exports: {}};
const mockRequire = (specifier) => {
    if (specifier === 'react') return React;
    if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
    if (specifier === '@apollo/client/react') {
        return {
            useApolloClient: () => ({}),
            useQuery: (query, options) => {
                queryCalls.push({query, options});
                return options.skip ? {data: undefined, loading: false} : response;
            },
        };
    }
    if (specifier === '@hugeicons/react') return {HugeiconsIcon: () => null};
    if (specifier === '@hugeicons/core-free-icons') return new Proxy({}, {get: () => ({})});
    if (specifier === '@/components/ui/button') {
        return {Button: ({children, ...props}) => React.createElement('button', props, children)};
    }
    if (specifier === '@/components/ui/input') return {Input: MockInput};
    if (specifier === '@/components/ui/field') {
        return {FieldError: ({children}) => React.createElement('div', {role: 'alert'}, children)};
    }
    if (specifier === '@/lib/utils') return {cn: (...classes) => classes.filter(Boolean).join(' ')};
    if (specifier === '@/lib/location-slug') return {location_slug: 'i.mpm.ax/loc/'};
    if (specifier === '@/lib/validations/location-link') return require('../../lib/validations/location-link.ts');
    if (specifier === '@/components/entity-combobox') return {EntityCombobox: FakeEntityCombobox};
    if (specifier === '@/app/locations/location-queries') {
        return {
            SEARCH_LOCATIONS,
            lookupLocationById: async (_client, id) => {
                lookups.push(id);
                return lookupResult;
            },
        };
    }
    throw new Error(`Unexpected location select dependency: ${specifier}`);
};
new Function('require', 'module', 'exports', compiled)(mockRequire, componentModule, componentModule.exports);
const {LocationSelect} = componentModule.exports;

function Harness({initialLocation = null, disabled, error}) {
    const [selectedLocation, setSelectedLocation] = React.useState(initialLocation);
    return React.createElement(LocationSelect, {
        selectedLocation,
        disabled,
        error,
        onChange: (location) => {
            changes.push(location);
            setSelectedLocation(location);
        },
    });
}

const search = () => screen.getByRole('textbox', {name: 'Search locations'});

beforeEach(() => {
    response = {data: {archive_location: [shelf, unnamed]}, loading: false};
    lookupResult = shelf;
});

afterEach(() => {
    cleanup();
    queryCalls.length = 0;
    changes.length = 0;
    lookups.length = 0;
});

describe('LocationSelect', {concurrency: false}, () => {
    it('does not search until the input is focused', () => {
        render(React.createElement(Harness));

        assert.equal(queryCalls.at(-1).options.skip, true);
    });

    it('lists locations with their parent, searching by the typed name', async () => {
        render(React.createElement(Harness));
        fireEvent.focus(search());

        assert.equal(queryCalls.at(-1).query, SEARCH_LOCATIONS);
        assert.deepEqual(queryCalls.at(-1).options.variables, {search: undefined, limit: 20});
        assert.ok(screen.getByRole('button', {name: /Shelf 9.*in Store Room.*#9/}));
        assert.ok(screen.getByRole('button', {name: /Location 10/}));

        fireEvent.change(search(), {target: {value: 'shelf'}});
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 350));
        });
        assert.deepEqual(queryCalls.at(-1).options.variables, {search: 'shelf', limit: 20});
    });

    it('selects a location, shows its URI, then removes or changes it', () => {
        render(React.createElement(Harness));
        fireEvent.focus(search());
        fireEvent.click(screen.getByRole('button', {name: /Shelf 9/}));

        assert.deepEqual(changes, [shelf]);
        assert.match(document.body.textContent, /i\.mpm\.ax\/loc\/9 · in Store Room/);

        fireEvent.click(screen.getByRole('button', {name: 'Remove'}));
        assert.deepEqual(changes, [shelf, null]);
        assert.ok(search());
    });

    it('selects the location named by a scanned link when Enter is pressed', async () => {
        render(React.createElement(Harness));
        await act(async () => {
            fireEvent.change(search(), {target: {value: 'i.mpm.ax/loc/9'}});
            fireEvent.keyDown(search(), {key: 'Enter'});
        });

        assert.deepEqual(lookups, ['9']);
        assert.deepEqual(changes, [shelf]);
    });

    it('selects by a bare numeric ID', async () => {
        render(React.createElement(Harness));
        await act(async () => {
            fireEvent.change(search(), {target: {value: '9'}});
            fireEvent.keyDown(search(), {key: 'Enter'});
        });

        assert.deepEqual(lookups, ['9']);
        assert.deepEqual(changes, [shelf]);
    });

    it('shows an error for an unknown or malformed link', async () => {
        lookupResult = null;
        render(React.createElement(Harness));
        await act(async () => {
            fireEvent.change(search(), {target: {value: '404'}});
            fireEvent.keyDown(search(), {key: 'Enter'});
        });
        assert.match(screen.getByRole('alert').textContent, /No accessible location was found/);
        assert.deepEqual(changes, []);

        await act(async () => {
            fireEvent.change(search(), {target: {value: 'i.mpm.ax/loc/9?x=1'}});
            fireEvent.keyDown(search(), {key: 'Enter'});
        });
        assert.match(screen.getByRole('alert').textContent, /no spaces, query string, or fragment/);
    });

    it('ignores Enter on a name search, without submitting the form', async () => {
        render(React.createElement(Harness));
        fireEvent.change(search(), {target: {value: 'shelf'}});
        let notPrevented = true;
        await act(async () => {
            notPrevented = fireEvent.keyDown(search(), {key: 'Enter'});
        });

        assert.equal(notPrevented, false);
        assert.deepEqual(lookups, []);
        assert.deepEqual(changes, []);
        assert.equal(screen.queryByRole('alert'), null);
    });

    it('shows loading and empty states', () => {
        response = {data: undefined, loading: true};
        const view = render(React.createElement(Harness));
        fireEvent.focus(search());
        assert.match(document.body.textContent, /Searching locations/);

        response = {data: {archive_location: []}, loading: false};
        view.rerender(React.createElement(Harness));
        assert.match(document.body.textContent, /No locations found\./);
    });

    it('hides the buttons when disabled and shows an error', () => {
        render(React.createElement(Harness, {initialLocation: shelf, disabled: true, error: 'Pick one'}));

        assert.equal(screen.queryByRole('button', {name: 'Change'}), null);
        assert.equal(screen.queryByRole('button', {name: 'Remove'}), null);
        assert.equal(screen.getByRole('alert').textContent, 'Pick one');
    });
});
