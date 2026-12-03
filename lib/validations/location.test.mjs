import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {buildLocationCreateInput, locationFormSchema} from './location.ts';

describe('locationFormSchema', () => {
    it('requires a non-blank location name', () => {
        const result = locationFormSchema.safeParse({name: '  ', type: 'site', status: 'published'});

        assert.equal(result.success, false);
    });

    it('requires one of the supported location types', () => {
        for (const type of [undefined, '', 'location', 'Site', ' shelf ']) {
            const result = locationFormSchema.safeParse({name: 'Main Archive', type, status: 'published'});
            assert.equal(result.success, false, `Expected ${String(type)} to be rejected`);
        }

        for (const type of ['site', 'zone', 'container']) {
            const values = locationFormSchema.parse({name: 'Main Archive', type, status: 'published'});
            assert.equal(buildLocationCreateInput(values).type, type);
        }
    });
});

describe('buildLocationCreateInput', () => {
    it('trims form fields for a root location', () => {
        const values = locationFormSchema.parse({
            name: '  Main Archive  ',
            slug: '  main-archive  ',
            type: 'site',
            description: '  Primary collection  ',
            status: 'published',
        });

        assert.deepEqual(buildLocationCreateInput(values), {
            name: 'Main Archive',
            slug: 'main-archive',
            type: 'site',
            description: 'Primary collection',
            status: 'published',
        });
    });

    it('omits blank optional fields for a root location', () => {
        const values = locationFormSchema.parse({
            name: 'Main Archive',
            slug: '  ',
            type: 'zone',
            description: ' ',
            status: 'published',
        });

        assert.deepEqual(buildLocationCreateInput(values), {
            name: 'Main Archive',
            status: 'published',
            type: 'zone',
        });
    });

});