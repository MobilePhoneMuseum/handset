import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {parseScanCode, ScanCodeError} from './scan-code.ts';

const host = 'i.mpm.ax';

describe('parseScanCode', () => {
    it('parses product, location and asset links', () => {
        assert.deepEqual(parseScanCode('i.mpm.ax/pr/12', host), {kind: 'product', id: '12'});
        assert.deepEqual(parseScanCode('i.mpm.ax/loc/34', host), {kind: 'location', id: '34'});
        assert.deepEqual(parseScanCode('i.mpm.ax/a/56', host), {kind: 'asset', id: '56'});
    });

    it('accepts a scheme, a trailing slash, surrounding whitespace and an uppercase host', () => {
        assert.deepEqual(parseScanCode('https://i.mpm.ax/pr/12/', host), {kind: 'product', id: '12'});
        assert.deepEqual(parseScanCode('http://I.MPM.AX/loc/34', host), {kind: 'location', id: '34'});
        assert.deepEqual(parseScanCode('  i.mpm.ax/a/56\n', host), {kind: 'asset', id: '56'});
        assert.deepEqual(parseScanCode('HTTPS://I.MPM.AX/PR/12', host), {kind: 'product', id: '12'});
        assert.deepEqual(parseScanCode('Http://i.mpm.ax/A/56/', host), {kind: 'asset', id: '56'});
    });

    it('rejects unknown paths and non-numeric IDs on the short URL host', () => {
        for (const value of ['i.mpm.ax/foo/1', 'i.mpm.ax/pr/abc', 'i.mpm.ax/pr/', 'i.mpm.ax', 'https://i.mpm.ax/loc/1/2', 'i.mpm.ax/pr/1?x=1']) {
            assert.throws(() => parseScanCode(value, host), ScanCodeError, value);
        }
    });

    it('treats anything else as an IMEI', () => {
        assert.deepEqual(parseScanCode('356938035643809', host), {kind: 'imei', imei: '356938035643809'});
        assert.deepEqual(parseScanCode(' SN-ABC123 ', host), {kind: 'imei', imei: 'SN-ABC123'});
        assert.deepEqual(parseScanCode('example.com/pr/1', host), {kind: 'imei', imei: 'example.com/pr/1'});
    });

    it('rejects empty input and over-long IMEIs', () => {
        assert.throws(() => parseScanCode('   ', host), ScanCodeError);
        assert.throws(() => parseScanCode('1'.repeat(65), host), ScanCodeError);
        assert.deepEqual(parseScanCode('1'.repeat(64), host), {kind: 'imei', imei: '1'.repeat(64)});
    });
});
