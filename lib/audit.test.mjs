import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {addAuditProduct, findAuditRow, initAudit, markPresent, summariseAudit, undoAuditScan} from './audit.ts';

const product = (id, imei, locationId = '20') => ({
    id,
    status: 'published',
    imei,
    description: null,
    location: locationId ? {id: locationId, name: `Location ${locationId}`, slug: null, type: null} : null,
    model_id: null,
});
const expected = [product('1', '356938035643809'), product('2', 'SN-ABC123')];

describe('audit', () => {
    it('starts with every expected product missing', () => {
        assert.deepEqual(initAudit(expected).map((row) => row.status), ['missing', 'missing']);
    });

    it('finds rows by ID or by IMEI, ignoring case and surrounding whitespace', () => {
        const rows = initAudit(expected);
        assert.equal(findAuditRow(rows, {id: '2'})?.product.id, '2');
        assert.equal(findAuditRow(rows, {id: 2})?.product.id, '2');
        assert.equal(findAuditRow(rows, {imei: ' sn-abc123 '})?.product.id, '2');
        assert.equal(findAuditRow(rows, {imei: '000'}), undefined);
        assert.equal(findAuditRow(rows, {id: '9'}), undefined);
    });

    it('marks a missing product present without touching the others', () => {
        const rows = markPresent(initAudit(expected), '1');
        assert.deepEqual(rows.map((row) => row.status), ['present', 'missing']);
    });

    it('does not change a new product when it is marked present', () => {
        const rows = markPresent(addAuditProduct(initAudit(expected), product('3', null, '30'), '20'), '3');
        assert.equal(rows[2].status, 'new');
    });

    it('adds products from elsewhere as new, keeping where they came from', () => {
        const rows = addAuditProduct(initAudit(expected), product('3', null, '30'), '20');
        assert.equal(rows.length, 3);
        assert.equal(rows[2].status, 'new');
        assert.equal(rows[2].product.location.id, '30');
        assert.equal(addAuditProduct(initAudit(expected), product('4', null, null), '20')[2].status, 'new');
    });

    it('adds products already recorded at this location as present, and ignores duplicates', () => {
        const rows = addAuditProduct(initAudit(expected), product('5', null, '20'), '20');
        assert.equal(rows[2].status, 'present');
        assert.equal(addAuditProduct(rows, product('5', null, '20'), '20'), rows);
    });

    it('undoes scans: new products are removed, present ones go back to missing', () => {
        let rows = markPresent(initAudit(expected), '1');
        rows = addAuditProduct(rows, product('3', null, '30'), '20');
        assert.deepEqual(undoAuditScan(rows, '1').map((row) => [row.product.id, row.status]),
            [['1', 'missing'], ['2', 'missing'], ['3', 'new']]);
        assert.deepEqual(undoAuditScan(rows, '3').map((row) => [row.product.id, row.status]),
            [['1', 'present'], ['2', 'missing']]);
        assert.deepEqual(undoAuditScan(rows, '2').map((row) => row.status), ['present', 'missing', 'new']);
    });

    it('summarises rows by status', () => {
        let rows = markPresent(initAudit(expected), '2');
        rows = addAuditProduct(rows, product('3', null, '30'), '20');
        const summary = summariseAudit(rows);
        assert.deepEqual(summary.missing.map((row) => row.product.id), ['1']);
        assert.deepEqual(summary.present.map((row) => row.product.id), ['2']);
        assert.deepEqual(summary.new.map((row) => row.product.id), ['3']);
    });
});
