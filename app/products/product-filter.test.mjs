import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {describe, it} from 'node:test';
import typescript from 'typescript';

const source = await readFile(new URL('./product-filter.ts', import.meta.url), 'utf8');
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
        throw new Error(`Unexpected product filter dependency: ${specifier}`);
    },
    filterModule,
    filterModule.exports,
);
const host = 'i.mpm.ax';
const buildProductFilter = (search, status) => filterModule.exports.buildProductFilter(search, status, host);

const textConditions = (word) => [
    {imei: {_icontains: word}},
    {model_id: {name: {_icontains: word}}},
    {model_id: {display_name: {_icontains: word}}},
    {model_id: {brand_id: {name: {_icontains: word}}}},
];

describe('buildProductFilter', () => {
    it('returns undefined without search words or a status', () => {
        assert.equal(buildProductFilter('', 'all'), undefined);
        assert.equal(buildProductFilter('   ', 'all'), undefined);
    });

    it('filters by status only', () => {
        assert.deepEqual(buildProductFilter('', 'draft'), {
            _and: [{status: {_eq: 'draft'}}],
        });
    });

    it('matches a text word against IMEI, model and brand but not ID', () => {
        assert.deepEqual(buildProductFilter('nokia', 'all'), {
            _and: [{_or: textConditions('nokia')}],
        });
    });

    it('adds an exact ID match for numeric words', () => {
        assert.deepEqual(buildProductFilter('3310', 'all'), {
            _and: [{_or: [{id: {_eq: 3310}}, ...textConditions('3310')]}],
        });
    });

    it('requires every word to match', () => {
        assert.deepEqual(buildProductFilter('  Nokia   3310 ', 'all'), {
            _and: [
                {_or: textConditions('Nokia')},
                {_or: [{id: {_eq: 3310}}, ...textConditions('3310')]},
            ],
        });
    });

    it('combines search words with the status', () => {
        assert.deepEqual(buildProductFilter('nokia', 'published'), {
            _and: [
                {_or: textConditions('nokia')},
                {status: {_eq: 'published'}},
            ],
        });
    });

    it('matches a product URI by exact ID only', () => {
        assert.deepEqual(buildProductFilter('i.mpm.ax/pr/123', 'all'), {
            _and: [{id: {_eq: 123}}],
        });
    });

    it('accepts a product URI with a scheme, mixed case and a trailing slash', () => {
        assert.deepEqual(buildProductFilter('https://I.MPM.AX/PR/123/', 'all'), {
            _and: [{id: {_eq: 123}}],
        });
    });

    it('combines a product URI with the status', () => {
        assert.deepEqual(buildProductFilter('i.mpm.ax/pr/123', 'draft'), {
            _and: [{id: {_eq: 123}}, {status: {_eq: 'draft'}}],
        });
    });

    it('treats location, asset, shortened and other-host URIs as plain text', () => {
        for (const word of ['i.mpm.ax/loc/5', 'i.mpm.ax/a/5', 'pr/123', '/pr/123', 'example.com/pr/123', 'i.mpm.ax/pr/abc']) {
            assert.deepEqual(buildProductFilter(word, 'all'), {
                _and: [{_or: textConditions(word)}],
            }, word);
        }
    });
});
