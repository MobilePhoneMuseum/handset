import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {describe, it} from 'node:test';
import typescript from 'typescript';

const source = await readFile(new URL('./asset-filter.ts', import.meta.url), 'utf8');
const compiled = typescript.transpileModule(source, {
    compilerOptions: {
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020,
    },
}).outputText;
const require = createRequire(import.meta.url);
const filterModule = {exports: {}};
new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === '@/lib/scan-code') return require('../../lib/scan-code.ts');
        throw new Error(`Unexpected asset filter dependency: ${specifier}`);
    },
    filterModule,
    filterModule.exports,
);
const host = 'i.mpm.ax';
const buildAssetFilter = (search, lifecycle) => filterModule.exports.buildAssetFilter(search, lifecycle, host);

const textConditions = (word) => [
    {name: {_icontains: word}},
    {type: {_icontains: word}},
    {serial: {_icontains: word}},
    {description: {_icontains: word}},
];

describe('buildAssetFilter', () => {
    it('returns undefined without search words or a lifecycle', () => {
        assert.equal(buildAssetFilter('', 'all'), undefined);
        assert.equal(buildAssetFilter('   ', 'all'), undefined);
        assert.equal(buildAssetFilter('', ''), undefined);
    });

    it('filters by lifecycle only', () => {
        assert.deepEqual(buildAssetFilter('', 'write_off'), {_and: [{lifecycle: {_eq: 'write_off'}}]});
    });

    it('requires every word to match a text field, adding an exact ID match for numeric words', () => {
        assert.deepEqual(buildAssetFilter('charger 42', 'all'), {
            _and: [
                {_or: textConditions('charger')},
                {_or: [{id: {_eq: 42}}, ...textConditions('42')]},
            ],
        });
    });

    it('matches only the ID for an asset URI, and combines it with the lifecycle', () => {
        assert.deepEqual(buildAssetFilter('https://i.mpm.ax/a/56', 'stored'), {
            _and: [{id: {_eq: 56}}, {lifecycle: {_eq: 'stored'}}],
        });
        assert.deepEqual(buildAssetFilter('i.mpm.ax/a/7', 'all'), {_and: [{id: {_eq: 7}}]});
    });

    it('treats product, location and other-host URIs as plain text', () => {
        for (const word of ['i.mpm.ax/pr/1', 'i.mpm.ax/loc/2', 'example.com/a/3']) {
            assert.deepEqual(buildAssetFilter(word, 'all'), {_and: [{_or: textConditions(word)}]});
        }
    });
});
