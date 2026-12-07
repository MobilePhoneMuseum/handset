import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {describeGeo, formatCoordinates, getMapUrl} from './geo.ts';

describe('describeGeo', () => {
    it('reads a GeoJSON point, longitude first', () => {
        assert.deepEqual(describeGeo({type: 'Point', coordinates: [-0.127758, 51.507351]}),
            {kind: 'point', latitude: 51.507351, longitude: -0.127758});
    });

    it('names other shapes, and gives up on anything else', () => {
        assert.deepEqual(describeGeo({type: 'Polygon', coordinates: [[[0, 0], [1, 1], [1, 0], [0, 0]]]}),
            {kind: 'shape', type: 'Polygon'});
        for (const geo of [null, 'POINT(0 0)', {}, {type: 'Point', coordinates: ['a', 'b']}, 42]) {
            assert.equal(describeGeo(geo).kind, ['Point'].includes(geo?.type) ? 'shape' : 'unknown', JSON.stringify(geo));
        }
    });
});

describe('formatCoordinates', () => {
    it('puts latitude first, to five decimal places without trailing zeros', () => {
        assert.equal(formatCoordinates(51.507351, -0.127758), '51.50735, -0.12776');
        assert.equal(formatCoordinates(10, -20.5), '10, -20.5');
    });
});

describe('getMapUrl', () => {
    it('links to the point on OpenStreetMap', () => {
        assert.equal(getMapUrl(51.5, -0.12), 'https://www.openstreetmap.org/?mlat=51.5&mlon=-0.12#map=17/51.5/-0.12');
    });
});
