import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {loginPath, safeRedirectPath} from './redirect.ts';

describe('safeRedirectPath', () => {
    it('keeps paths on this site, with their query strings', () => {
        assert.equal(safeRedirectPath('/products?q=nokia&page=2'), '/products?q=nokia&page=2');
        assert.equal(safeRedirectPath('/location/20/audit'), '/location/20/audit');
    });

    it('sends anything else home', () => {
        for (const value of [null, undefined, '', 'https://example.com', '//example.com', '/\\example.com', 'products', '/login', '/login?next=/x']) {
            assert.equal(safeRedirectPath(value), '/', String(value));
        }
    });
});

describe('loginPath', () => {
    it('returns to the page afterwards and gives the reason', () => {
        assert.equal(loginPath('/products?q=nokia', 'expired'), '/login?next=%2Fproducts%3Fq%3Dnokia&reason=expired');
        assert.equal(loginPath('/'), '/login');
        assert.equal(loginPath('https://example.com', 'expired'), '/login?reason=expired');
    });
});
