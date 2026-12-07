import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {describe, it} from 'node:test';
import typescript from 'typescript';

const source = await readFile(new URL('./asset.ts', import.meta.url), 'utf8');
const compiled = typescript.transpileModule(source, {
    compilerOptions: {
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020,
    },
}).outputText;
const require = createRequire(import.meta.url);
const assetModule = {exports: {}};
new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'zod') return require('zod');
        if (specifier === '@/lib/asset-lifecycle') return require('../asset-lifecycle.ts');
        throw new Error(`Unexpected asset validation dependency: ${specifier}`);
    },
    assetModule,
    assetModule.exports,
);
const {assetFormSchema, assetSerialSchema, buildAssetCreateInput} = assetModule.exports;

const validValues = {
    name: 'Display case',
    type: '',
    serial: '',
    lifecycle: 'stored',
    is_museum_article: false,
    description: '',
    product: null,
    reference_photo: null,
};

describe('assetFormSchema', () => {
    it('accepts a minimal asset and trims text fields', () => {
        const result = assetFormSchema.parse({...validValues, name: '  Display case  ', serial: ' SN-1 '});
        assert.equal(result.name, 'Display case');
        assert.equal(result.serial, 'SN-1');
    });

    it('requires a non-blank name', () => {
        const result = assetFormSchema.safeParse({...validValues, name: '   '});
        assert.equal(result.success, false);
        assert.equal(result.error.issues[0].message, 'Name is required');
    });

    it('only accepts the Directus lifecycle choices', () => {
        assert.equal(assetFormSchema.safeParse({...validValues, lifecycle: 'write_off'}).success, true);
        assert.equal(assetFormSchema.safeParse({...validValues, lifecycle: 'archived'}).success, false);
    });

    it('limits the serial to 64 characters', () => {
        assert.equal(assetFormSchema.safeParse({...validValues, serial: 'x'.repeat(64)}).success, true);
        const result = assetFormSchema.safeParse({...validValues, serial: 'x'.repeat(65)});
        assert.equal(result.error.issues[0].message, 'Serial must be 64 characters or less');
    });
});

describe('assetSerialSchema', () => {
    it('trims a scanned serial', () => {
        assert.equal(assetSerialSchema.parse('  SN-1\n'), 'SN-1');
    });

    it('requires a serial of at most 64 characters', () => {
        assert.equal(assetSerialSchema.safeParse('   ').error.issues[0].message, 'Serial Number is required');
        assert.equal(assetSerialSchema.safeParse('x'.repeat(64)).success, true);
        assert.equal(
            assetSerialSchema.safeParse('x'.repeat(65)).error.issues[0].message,
            'Serial must be 64 characters or less',
        );
    });
});

describe('buildAssetCreateInput', () => {
    it('leaves out blank optional fields and relations', () => {
        assert.deepEqual(buildAssetCreateInput(validValues), {
            name: 'Display case',
            type: undefined,
            serial: undefined,
            lifecycle: 'stored',
            is_museum_article: false,
            description: undefined,
            product: undefined,
            location: undefined,
            reference_photo: undefined,
        });
    });

    it('links the selected product and uploaded photo', () => {
        const input = buildAssetCreateInput({
            ...validValues,
            type: ' Charger ',
            serial: 'SN-1',
            lifecycle: 'reserved',
            is_museum_article: true,
            description: ' Boxed ',
            product: {id: '12', imei: '356938035643809', model_id: null},
            reference_photo: {id: 'file-1', storage: 'local', filename_download: 'photo.jpg', title: 'Photo'},
        });

        assert.deepEqual(input, {
            name: 'Display case',
            type: 'Charger',
            serial: 'SN-1',
            lifecycle: 'reserved',
            is_museum_article: true,
            description: 'Boxed',
            product: {id: '12'},
            location: undefined,
            reference_photo: {id: 'file-1', storage: 'local', filename_download: 'photo.jpg'},
        });
    });

    it('links the selected location with its slug', () => {
        assert.deepEqual(
            buildAssetCreateInput({...validValues, location: {id: '9', slug: 'shelf-9', name: 'Shelf 9'}}).location,
            {id: '9', slug: 'shelf-9'},
        );
        assert.deepEqual(buildAssetCreateInput({...validValues, location: {id: '9'}}).location, {
            id: '9',
            slug: undefined
        });
    });
});
