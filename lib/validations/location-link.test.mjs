import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {parseLocationLink} from './location-link.ts';

const locationSlug = 'i.mpm.ax/loc/';

describe('parseLocationLink', () => {
    it('accepts a bare location ID as a literal value', () => {
        assert.equal(parseLocationLink('loc-123', locationSlug), 'loc-123');
        assert.equal(parseLocationLink('  loc-123  ', locationSlug), 'loc-123');
        assert.equal(parseLocationLink('loc%2F123', locationSlug), 'loc%2F123');
    });

    it('rejects invalid bare IDs without treating malformed links as IDs', () => {
        for (const id of ['', '   ', '.', '..', 'bad/id', 'bad\\id', 'bad?id', 'bad#id', 'bad id', 'bad\u0000id']) {
            assert.throws(() => parseLocationLink(id, locationSlug));
        }
        assert.throws(() => parseLocationLink('https://example.com/loc/123', locationSlug));
    });

    it('accepts the configured location prefix with optional schemes and surrounding whitespace', () => {
        assert.equal(parseLocationLink(`${locationSlug}123`, locationSlug), '123');
        assert.equal(parseLocationLink(`  https://${locationSlug}123  `, locationSlug), '123');
        assert.equal(parseLocationLink(`http://${locationSlug}123`, locationSlug), '123');
    });

    it('accepts scanned links in any case and with a trailing slash, keeping the ID case', () => {
        assert.equal(parseLocationLink('HTTPS://I.MPM.AX/LOC/123', locationSlug), '123');
        assert.equal(parseLocationLink('Http://i.mpm.ax/Loc/loc-AB', locationSlug), 'loc-AB');
        assert.equal(parseLocationLink(`https://${locationSlug}123/`, locationSlug), '123');
        assert.equal(parseLocationLink(`${locationSlug}123/`, locationSlug), '123');
    });

    it('identifies upper-case configured-host URIs for other kinds as non-location URIs', () => {
        const message = "That isn't a Location URI. Please scan a Location URI, or enter the ID manually.";
        assert.throws(() => parseLocationLink('HTTPS://I.MPM.AX/PR/12', locationSlug), {message});
    });

    it('identifies configured-host URIs missing the location path segment', () => {
        const message = "That isn't a Location URI. Please scan a Location URI, or enter the ID manually.";
        for (const uri of ['i.mpm.ax', 'i.mpm.ax/123', 'https://i.mpm.ax/123']) {
            assert.throws(() => parseLocationLink(uri, locationSlug), {message});
        }
    });

    it('does not use the missing-location-path error for unrelated hosts or paths containing the segment', () => {
        const message = "That isn't a Location URI. Please scan a Location URI, or enter the ID manually.";
        for (const uri of ['example.com/123', 'i.mpm.ax/other/loc/123']) {
            assert.throws(() => parseLocationLink(uri, locationSlug), (error) => error.message !== message);
        }
    });

    it('uses the supplied prefix rather than accepting a fixed host', () => {
        const customLocationSlug = 'collection.example/loc/';
        assert.equal(parseLocationLink(`${customLocationSlug}123`, customLocationSlug), '123');
        assert.throws(() => parseLocationLink('mpm.ax/loc/123', customLocationSlug));
    });

    it('decodes an encoded ID once', () => {
        assert.equal(parseLocationLink(`${locationSlug}location%20one`, locationSlug), 'location one');
        assert.equal(parseLocationLink(`${locationSlug}%252F`, locationSlug), '%2F');
    });

    it('rejects unrelated hosts, credentials, and unsupported schemes', () => {
        for (const link of [
            'example.com/loc/123',
            `https://user@${locationSlug}123`,
            `ftp://${locationSlug}123`,
        ]) {
            assert.throws(() => parseLocationLink(link, locationSlug));
        }
    });

    it('rejects malformed paths, empty IDs, query strings, and fragments', () => {
        for (const link of [
            'i.mpm.ax/location/123',
            locationSlug,
            `${locationSlug}123/extra`,
            `${locationSlug}123//`,
            `${locationSlug}/`,
            `${locationSlug}123?source=copy`,
            `${locationSlug}123#section`,
            'i.mpm.ax/other/../loc/123',
            `${locationSlug}123/../456`,
            'i.mpm.ax\\loc\\123',
        ]) {
            assert.throws(() => parseLocationLink(link, locationSlug));
        }
    });

    it('rejects invalid encodings, encoded path separators, and empty IDs', () => {
        for (const link of [
            `${locationSlug}%`,
            `${locationSlug}%2F`,
            `${locationSlug}%5c`,
            `${locationSlug}%20%20`,
        ]) {
            assert.throws(() => parseLocationLink(link, locationSlug));
        }
        assert.throws(() => parseLocationLink('   ', locationSlug));
    });
});