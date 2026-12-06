import assert from 'node:assert/strict';
import {beforeEach, describe, it} from 'node:test';

const vibrations = [];
const oscillators = [];

class FakeAudioContext {
    state = 'suspended';
    currentTime = 0;
    destination = {};

    resume() {
        this.state = 'running';
        return Promise.resolve();
    }

    createOscillator() {
        const oscillator = {
            frequency: {value: 0},
            connect: (node) => node,
            start: (at) => Object.assign(oscillator, {startedAt: at}),
            stop: (at) => Object.assign(oscillator, {stoppedAt: at}),
        };
        oscillators.push(oscillator);
        return oscillator;
    }

    createGain() {
        return {
            gain: {
                setValueAtTime() {
                }, linearRampToValueAtTime() {
                }
            }, connect: (node) => node
        };
    }
}

Object.defineProperty(globalThis, 'navigator', {
    value: {vibrate: (pattern) => vibrations.push(pattern)},
    configurable: true
});
globalThis.window = {AudioContext: FakeAudioContext};

const {giveScanFeedback, TONES, VIBRATION_PATTERNS} = await import('./scan-feedback.ts');

describe('giveScanFeedback', () => {
    beforeEach(() => {
        vibrations.length = 0;
        oscillators.length = 0;
    });

    it('vibrates a distinct pattern for each outcome', () => {
        for (const feedback of ['success', 'warning', 'error']) {
            giveScanFeedback(feedback, {vibration: true, sound: false});
        }
        assert.deepEqual(vibrations, [VIBRATION_PATTERNS.success, VIBRATION_PATTERNS.warning, VIBRATION_PATTERNS.error]);
        assert.equal(new Set(vibrations.map(String)).size, 3);
        assert.equal(oscillators.length, 0);
    });

    it('plays the outcome tones one after another', () => {
        giveScanFeedback('error', {vibration: false, sound: true});
        assert.equal(vibrations.length, 0);
        assert.deepEqual(oscillators.map((oscillator) => oscillator.frequency.value), TONES.error.map((tone) => tone.frequency));
        assert.ok(oscillators[1].startedAt > oscillators[0].stoppedAt);
    });

    it('does nothing when both are off, and never throws', () => {
        giveScanFeedback('success', {vibration: false, sound: false});
        assert.equal(vibrations.length + oscillators.length, 0);

        const vibrate = navigator.vibrate;
        navigator.vibrate = () => {
            throw new Error('blocked');
        };
        assert.doesNotThrow(() => giveScanFeedback('success', {vibration: true, sound: true}));
        navigator.vibrate = vibrate;
    });
});
