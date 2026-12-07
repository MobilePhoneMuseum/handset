export type ScanCode =
    | { kind: 'product'; id: string }
    | { kind: 'location'; id: string }
    | { kind: 'asset'; id: string }
    | { kind: 'imei'; imei: string };

const SCAN_CODE_KINDS = {
    pr: 'product',
    loc: 'location',
    a: 'asset',
} as const;

const IMEI_MAX_LENGTH = 64;

export class ScanCodeError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ScanCodeError';
    }
}

export function parseScanCode(value: string, shortUrlHost: string): ScanCode {
    const input = value.trim();
    if (!input) {
        throw new ScanCodeError(`Scan a label, or enter an IMEI/Serial Number.`);
    }

    const host = shortUrlHost.toLowerCase();
    const withoutScheme = input.replace(/^https?:\/\//i, '');
    const [inputHost] = withoutScheme.split(/[/?#\\]/, 1);
    if (inputHost.toLowerCase() === host) {
        const path = withoutScheme.slice(inputHost.length);
        const match = path.match(/^\/(pr|loc|a)\/(\d+)\/?$/i);
        if (!match) {
            throw new ScanCodeError(`Unrecognised ${shortUrlHost} code. Expected ${shortUrlHost}/pr/, /loc/ or /a/ followed by a numeric ID.`);
        }
        const kind = SCAN_CODE_KINDS[match[1].toLowerCase() as keyof typeof SCAN_CODE_KINDS];
        return {kind, id: match[2]};
    }

    if (input.length > IMEI_MAX_LENGTH) {
        throw new ScanCodeError(`IMEI/Serial must be ${IMEI_MAX_LENGTH} characters or less.`);
    }
    if (/[\u0000-\u001f\u007f]/u.test(input)) {
        throw new ScanCodeError('The IMEI/Serial contains invalid characters.');
    }

    return {kind: 'imei', imei: input};
}
