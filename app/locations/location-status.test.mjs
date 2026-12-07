import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import typescript from 'typescript';

const source = await readFile(new URL('./location-status.ts', import.meta.url), 'utf8');
const compiled = typescript.transpileModule(source, {
    compilerOptions: {
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020,
    },
}).outputText;
const locationStatusModule = {exports: {}};

new Function('module', 'exports', compiled)(locationStatusModule, locationStatusModule.exports);

const {getLocationStatusLabel} = locationStatusModule.exports;

test('uses the location table labels for known statuses', () => {
    assert.equal(getLocationStatusLabel('deleted'), 'Legacy');
    assert.equal(getLocationStatusLabel('draft'), 'Proposed');
    assert.equal(getLocationStatusLabel('published'), 'Active');
});

test('preserves unknown and missing statuses', () => {
    assert.equal(getLocationStatusLabel('archived'), 'archived');
    assert.equal(getLocationStatusLabel(null), null);
    assert.equal(getLocationStatusLabel(undefined), undefined);
});