import assert from 'node:assert/strict';
import {beforeEach, describe, it} from 'node:test';

let tokenResponse;
globalThis.fetch = async () => tokenResponse;
const signedIn = () => ({ok: true, json: async () => ({accessToken: 'token', expiresAt: Date.now() + 600_000})});
const signedOut = () => ({ok: false, json: async () => ({})});

describe('hasSessionEnded', () => {
    let accessToken;

    beforeEach(async () => {
        // A fresh module per test, as it remembers whether a token was ever handed out.
        accessToken = await import(`./access-token.ts?test=${Math.random()}`);
    });

    it('is false for visitors who never had a session', async () => {
        tokenResponse = signedOut();
        assert.equal(await accessToken.getAccessToken(), null);
        assert.equal(await accessToken.hasSessionEnded(), false);
    });

    it('is false while the session is still valid', async () => {
        tokenResponse = signedIn();
        assert.equal(await accessToken.getAccessToken(), 'token');
        assert.equal(await accessToken.hasSessionEnded(), false);
    });

    it('is true once a session that handed out a token no longer does', async () => {
        tokenResponse = signedIn();
        await accessToken.getAccessToken();
        tokenResponse = signedOut();
        assert.equal(await accessToken.hasSessionEnded(), true);
    });
});
