import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {JSDOM} from 'jsdom';
import {afterEach, beforeEach, describe, it} from 'node:test';
import typescript from 'typescript';
import {readFile} from 'node:fs/promises';
import {checkLocationParent} from '../../app/locations/location-queries.ts';

const require = createRequire(import.meta.url);
const React = require('react');
const source = await readFile(new URL('./change-location-parent-dialog.tsx', import.meta.url), 'utf8');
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
const client = {
    cache: {
        evict: (...args) => cacheEvictions.push(args),
        gc: () => cacheGcCalls++,
    },
};
const updateMutation = {};
const locationSlug = 'i.mpm.ax/loc/';
const child = {id: 'child-1', name: 'Created Location', location: null};
const parent = {id: 'parent-1', name: 'Room 4', location: null};
let lookupCalls;
let lookupHandler;
let mutationCalls;
let mutationHandler;
let cacheEvictions;
let cacheGcCalls;
const componentModule = {exports: {}};

new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier === '@apollo/client/react') {
            return {
                useApolloClient: () => client,
                useMutation: () => [async (options) => {
                    mutationCalls.push(options);
                    return mutationHandler(options);
                }],
            };
        }
        if (specifier === '@/components/ui/button') {
            return {
                Button: ({children, variant, ...props}) => React.createElement('button', {
                    ...props,
                    'data-variant': variant
                }, children),
            };
        }
        if (specifier === '@/components/ui/dialog') {
            return {
                Dialog: ({open, onOpenChange, children}) => open ? React.createElement(
                    React.Fragment,
                    null,
                    children,
                    React.createElement('button', {
                        type: 'button',
                        onClick: () => onOpenChange(false)
                    }, 'Request close'),
                ) : null,
                DialogContent: ({children}) => React.createElement('section', {role: 'dialog'}, children),
                DialogDescription: ({children}) => React.createElement('p', null, children),
                DialogFooter: ({children}) => React.createElement('div', null, children),
                DialogHeader: ({children}) => React.createElement('header', null, children),
                DialogTitle: ({children}) => React.createElement('h2', null, children),
            };
        }
        if (specifier === '@/components/ui/field') {
            return {
                Field: ({children, ...props}) => React.createElement('div', props, children),
                FieldDescription: ({children, ...props}) => React.createElement('p', props, children),
                FieldError: ({children, ...props}) => React.createElement('div', props, children),
                FieldGroup: ({children, ...props}) => React.createElement('div', props, children),
                FieldLabel: ({children, ...props}) => React.createElement('label', props, children),
            };
        }
        if (specifier === '@/components/ui/input') return {Input: (props) => React.createElement('input', props)};
        if (specifier === '@/app/locations/location-queries') {
            return {
                lookupLocationById: (...args) => {
                    lookupCalls.push(args);
                    return lookupHandler(args[1]);
                },
                checkLocationParent,
            };
        }
        if (specifier === '@/app/locations/new/queries') return {UPDATE_LOCATION_PARENT: updateMutation};
        if (specifier === '@/lib/apollo/location-cache') return require('../../lib/apollo/location-cache.ts');
        if (specifier === '@/lib/location-slug') return {location_slug: locationSlug};
        if (specifier === '@/lib/validations/location-link') return require('../../lib/validations/location-link.ts');
        if (specifier === '@hugeicons/react') {
            return {HugeiconsIcon: ({...props}) => React.createElement('span', props)};
        }
        if (specifier === '@hugeicons/core-free-icons') {
            return {LandPlotIcon: {name: 'LandPlotIcon'}, Loading03Icon: {name: 'Loading03Icon'}};
        }
        throw new Error(`Unexpected dependency: ${specifier}`);
    },
    componentModule,
    componentModule.exports,
);

const {ChangeLocationParentDialog} = componentModule.exports;

let parentChanges;

function DialogHarness() {
    const [open, setOpen] = React.useState(true);
    return React.createElement(ChangeLocationParentDialog, {
        locationId: child.id,
        locationName: child.name,
        canRemoveParent: true,
        open,
        onOpenChange: setOpen,
        onParentChanged: (nextParent) => parentChanges.push(nextParent),
    });
}

function fillParentLink(value = `${locationSlug}${parent.id}`) {
    fireEvent.change(screen.getByLabelText('Parent Location'), {target: {value}});
}

async function submitAndFlush() {
    await act(async () => {
        fireEvent.click(screen.getByRole('button', {name: 'Set Parent'}));
        await new Promise((resolve) => setTimeout(resolve, 0));
    });
}

// Unsetting asks for a second click to confirm.
async function removeParentAndFlush() {
    fireEvent.click(screen.getByRole('button', {name: 'Unset Parent'}));
    await act(async () => {
        fireEvent.click(screen.getByRole('button', {name: 'Confirm Unset Parent'}));
        await new Promise((resolve) => setTimeout(resolve, 0));
    });
}

describe('ChangeLocationParentDialog', {concurrency: false}, () => {
    beforeEach(() => {
        lookupCalls = [];
        mutationCalls = [];
        cacheEvictions = [];
        cacheGcCalls = 0;
        parentChanges = [];
        lookupHandler = async (id) => id === parent.id ? parent : id === child.id ? child : null;
        mutationHandler = async () => ({data: {update_archive_location_item: {id: child.id, location: parent}}});
    });

    afterEach(() => cleanup());

    it('sets a verified parent, evicts location lists, and closes the dialog', async () => {
        render(React.createElement(DialogHarness));
        fillParentLink();
        await submitAndFlush();

        assert.deepEqual(lookupCalls.map((call) => call[1]), [parent.id]);
        assert.deepEqual(mutationCalls, [{variables: {id: child.id, data: {location: {id: parent.id}}}}]);
        assert.deepEqual(cacheEvictions, [
            [{id: 'ROOT_QUERY', fieldName: 'archive_location'}],
            [{id: 'ROOT_QUERY', fieldName: 'archive_location_aggregated'}],
        ]);
        assert.equal(cacheGcCalls, 1);
        assert.deepEqual(parentChanges, [parent]);
        assert.equal(screen.queryByRole('dialog'), null);
    });

    it('unsets the parent without a lookup, evicts location lists, and closes the dialog', async () => {
        mutationHandler = async () => ({data: {update_archive_location_item: {id: child.id, location: null}}});
        render(React.createElement(DialogHarness));
        await removeParentAndFlush();

        assert.equal(lookupCalls.length, 0);
        assert.deepEqual(mutationCalls, [{variables: {id: child.id, data: {location: null}}}]);
        assert.deepEqual(cacheEvictions, [
            [{id: 'ROOT_QUERY', fieldName: 'archive_location'}],
            [{id: 'ROOT_QUERY', fieldName: 'archive_location_aggregated'}],
        ]);
        assert.equal(cacheGcCalls, 1);
        assert.deepEqual(parentChanges, [null]);
        assert.equal(screen.queryByRole('dialog'), null);
    });

    it('reports invalid input without looking up or updating a location', () => {
        render(React.createElement(DialogHarness));
        fillParentLink('example.com/loc/parent-1');
        fireEvent.click(screen.getByRole('button', {name: 'Set Parent'}));

        assert.ok(screen.getByRole('alert'));
        assert.equal(lookupCalls.length, 0);
        assert.equal(mutationCalls.length, 0);
        assert.ok(screen.getByRole('dialog'));
    });

    it('rejects the created location as its own parent', async () => {
        render(React.createElement(DialogHarness));
        fillParentLink(`${locationSlug}${child.id}`);
        await submitAndFlush();

        assert.match(screen.getByRole('alert').textContent, /cannot be its own parent/i);
        assert.equal(mutationCalls.length, 0);
        assert.ok(screen.getByRole('dialog'));
    });

    it('rejects a descendant whose ancestor path includes the created location', async () => {
        const descendant = {id: 'descendant-1', name: 'Shelf', location: {id: child.id, name: child.name}};
        lookupHandler = async (id) => id === descendant.id ? descendant : id === child.id ? child : null;
        render(React.createElement(DialogHarness));
        fillParentLink(`${locationSlug}${descendant.id}`);
        await submitAndFlush();

        assert.match(screen.getByRole('alert').textContent, /avoid a cycle/i);
        assert.deepEqual(lookupCalls.map((call) => call[1]), [descendant.id, child.id]);
        assert.equal(mutationCalls.length, 0);
        assert.ok(screen.getByRole('dialog'));
    });

    it('rejects an inaccessible ancestor instead of making an unsafe update', async () => {
        const parentWithMissingAncestor = {id: parent.id, name: parent.name, location: {id: 'missing-parent'}};
        lookupHandler = async (id) => id === parent.id ? parentWithMissingAncestor : null;
        render(React.createElement(DialogHarness));
        fillParentLink();
        await submitAndFlush();

        assert.match(screen.getByRole('alert').textContent, /full parent hierarchy/i);
        assert.equal(mutationCalls.length, 0);
        assert.ok(screen.getByRole('dialog'));
    });

    it('rejects a parent chain that is already cyclic', async () => {
        const cycleA = {id: 'cycle-a', name: 'A', location: {id: 'cycle-b'}};
        const cycleB = {id: 'cycle-b', name: 'B', location: {id: 'cycle-a'}};
        lookupHandler = async (id) => id === cycleA.id ? cycleA : id === cycleB.id ? cycleB : null;
        render(React.createElement(DialogHarness));
        fillParentLink(`${locationSlug}${cycleA.id}`);
        await submitAndFlush();

        assert.match(screen.getByRole('alert').textContent, /full parent hierarchy/i);
        assert.equal(mutationCalls.length, 0);
        assert.ok(screen.getByRole('dialog'));
    });

    it('blocks duplicate submissions and closing while the update is pending', async () => {
        let resolveMutation;
        mutationHandler = () => new Promise((resolve) => {
            resolveMutation = resolve;
        });
        render(React.createElement(DialogHarness));
        fillParentLink();
        const form = screen.getByRole('button', {name: 'Set Parent'}).closest('form');

        await act(async () => {
            fireEvent.submit(form);
            fireEvent.submit(form);
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        assert.equal(mutationCalls.length, 1);
        assert.equal(screen.getByRole('button', {name: 'Saving...'}).disabled, true);
        fireEvent.click(screen.getByRole('button', {name: 'Request close'}));
        assert.ok(screen.getByRole('dialog'));

        await act(async () => resolveMutation({
            data: {
                update_archive_location_item: {
                    id: child.id,
                    location: parent
                }
            }
        }));
        assert.equal(screen.queryByRole('dialog'), null);
    });

    it('asks for confirmation before unsetting the parent, and typing cancels it', async () => {
        render(React.createElement(DialogHarness));
        fireEvent.click(screen.getByRole('button', {name: 'Unset Parent'}));
        assert.equal(mutationCalls.length, 0);
        assert.equal(screen.getByRole('button', {name: 'Confirm Unset Parent'}).getAttribute('data-variant'), 'destructive');
        assert.match(screen.getByRole('alert').textContent, /will no longer be inside any location/);

        fireEvent.change(screen.getByRole('textbox'), {target: {value: '4'}});
        assert.ok(screen.getByRole('button', {name: 'Unset Parent'}));
        assert.equal(mutationCalls.length, 0);
    });

    it('blocks duplicate parent removals and closing while the removal is pending', async () => {
        let resolveMutation;
        mutationHandler = () => new Promise((resolve) => {
            resolveMutation = resolve;
        });
        render(React.createElement(DialogHarness));

        fireEvent.click(screen.getByRole('button', {name: 'Unset Parent'}));
        const confirm = screen.getByRole('button', {name: 'Confirm Unset Parent'});
        await act(async () => {
            fireEvent.click(confirm);
            fireEvent.click(confirm);
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        assert.equal(mutationCalls.length, 1);
        assert.equal(screen.getByRole('button', {name: 'Removing...'}).disabled, true);
        assert.equal(screen.getByRole('button', {name: 'Set Parent'}).disabled, true, 'only the unset button shows progress');
        fireEvent.click(screen.getByRole('button', {name: 'Request close'}));
        assert.ok(screen.getByRole('dialog'));

        await act(async () => resolveMutation({data: {update_archive_location_item: {id: child.id, location: null}}}));
        assert.equal(screen.queryByRole('dialog'), null);
    });

    it('keeps the dialog open when removing the parent fails', async () => {
        mutationHandler = async () => {
            throw new Error('Network unavailable');
        };
        render(React.createElement(DialogHarness));
        await removeParentAndFlush();

        assert.match(screen.getByRole('alert').textContent, /Unable to update the parent location/i);
        assert.equal(lookupCalls.length, 0);
        assert.equal(cacheEvictions.length, 0);
        assert.deepEqual(parentChanges, []);
        assert.ok(screen.getByRole('dialog'));
    });

    it('keeps the dialog and input available when the update fails', async () => {
        mutationHandler = async () => {
            throw new Error('Network unavailable');
        };
        render(React.createElement(DialogHarness));
        fillParentLink();
        await submitAndFlush();

        assert.match(screen.getByRole('alert').textContent, /Unable to update the parent location/i);
        assert.equal(screen.getByLabelText('Parent Location').value, `${locationSlug}${parent.id}`);
        assert.equal(cacheEvictions.length, 0);
        assert.deepEqual(parentChanges, []);
        assert.ok(screen.getByRole('dialog'));
    });
});