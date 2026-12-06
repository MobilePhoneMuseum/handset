'use client';

import React from 'react';
import {giveScanFeedback, type ScanFeedback} from '@/lib/scan-feedback';
import {getScanSound, getScanVibration} from '@/hooks/use-local-configuration';

/** Gives vibration and sound feedback for a scan's outcome, following the configuration menu's settings. */
export function useScanFeedback() {
    // The settings are read when feedback is given, so changing them needs no re-render.
    return React.useCallback((feedback: ScanFeedback) => giveScanFeedback(feedback, {
        vibration: getScanVibration(),
        sound: getScanSound(),
    }), []);
}
