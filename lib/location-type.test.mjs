import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import typescript from 'typescript';

const source = await readFile(new URL('./location-type.ts', import.meta.url), 'utf8');
const compiled = typescript.transpileModule(source, {
    compilerOptions: {
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020,
    },
}).outputText;
const locationTypeModule = {exports: {}};

new Function('module', 'exports', compiled)(locationTypeModule, locationTypeModule.exports);

const {getLocationTypeLabel, LOCATION_TYPE_OPTIONS} = locationTypeModule.exports;

test('formats the supported location type enum values', () => {
    assert.deepEqual(LOCATION_TYPE_OPTIONS, [
        {value: 'site', label: 'Physical Location'},
        {value: 'zone', label: 'Zone'},
        {value: 'container', label: 'Container'},
    ]);
    assert.equal(getLocationTypeLabel('site'), 'Physical Location');
    assert.equal(getLocationTypeLabel('zone'), 'Zone');
    assert.equal(getLocationTypeLabel('container'), 'Container');
});

test('preserves unknown and missing location types', () => {
    assert.equal(getLocationTypeLabel('Room'), 'Room');
    assert.equal(getLocationTypeLabel(''), '');
    assert.equal(getLocationTypeLabel(null), null);
    assert.equal(getLocationTypeLabel(undefined), undefined);
});