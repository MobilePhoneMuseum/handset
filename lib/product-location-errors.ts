export function isPermissionError(error: unknown): boolean {
    const message = error instanceof Error ? error.message : '';
    return /forbidden|unauthorized|permission|access denied|\b401\b|\b403\b/i.test(message);
}

export function getActionableError(error: unknown, action: 'lookup' | 'update'): string {
    if (isPermissionError(error)) {
        return action === 'lookup'
            ? 'You do not have permission to access that location. Confirm its link or contact an administrator.'
            : 'You do not have permission to change this product location. Contact an administrator.';
    }

    return action === 'lookup'
        ? 'Unable to verify this location. Check your connection and try again.'
        : 'Unable to update this product location. Check your connection and try again.';
}
