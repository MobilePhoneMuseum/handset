// Feedback that can be felt or heard, so a scan's outcome is clear without looking at the screen.

/** `warning` is for a scan that needs attention without having failed, e.g. a duplicate or a confirmation. */
export type ScanFeedback = 'success' | 'warning' | 'error';

export interface ScanFeedbackOptions {
    vibration: boolean;
    sound: boolean;
}

/** Milliseconds on, off, on… for navigator.vibrate. */
export const VIBRATION_PATTERNS: Record<ScanFeedback, number[]> = {
    success: [40],
    warning: [40, 60, 40],
    error: [120, 80, 120],
};

/** Notes played one after another: frequency in Hz, duration in milliseconds. */
export const TONES: Record<ScanFeedback, { frequency: number; duration: number }[]> = {
    success: [{frequency: 1320, duration: 70}],
    warning: [{frequency: 880, duration: 70}, {frequency: 880, duration: 70}],
    error: [{frequency: 330, duration: 110}, {frequency: 220, duration: 180}],
};

const GAP_SECONDS = 0.04;
const VOLUME = 0.12;

let audioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined' || typeof window.AudioContext === 'undefined') return null;
    audioContext ??= new window.AudioContext();
    // Browsers start the context suspended until the page has had a user gesture; scanning counts as one.
    if (audioContext.state === 'suspended') void audioContext.resume();
    return audioContext;
}

function playTones(feedback: ScanFeedback) {
    const context = getAudioContext();
    if (!context) return;

    let start = context.currentTime;
    for (const {frequency, duration} of TONES[feedback]) {
        const seconds = duration / 1000;
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency;
        // A short fade in and out avoids clicks at either end.
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(VOLUME, start + 0.01);
        gain.gain.linearRampToValueAtTime(0, start + seconds);
        oscillator.connect(gain).connect(context.destination);
        oscillator.start(start);
        oscillator.stop(start + seconds);
        start += seconds + GAP_SECONDS;
    }
}

/** Vibrates and/or beeps for a scan's outcome, as far as the device supports it. Never throws. */
export function giveScanFeedback(feedback: ScanFeedback, {vibration, sound}: ScanFeedbackOptions) {
    try {
        if (vibration && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(VIBRATION_PATTERNS[feedback]);
        }
        if (sound) playTones(feedback);
    } catch {
        // Feedback is a nicety; a device that refuses it shouldn't break scanning.
    }
}
