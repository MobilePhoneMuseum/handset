/** Where to go after logging in: a path on this site, or home for anything else (so links can't send users away). */
export function safeRedirectPath(value: string | null | undefined): string {
    if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return '/';
    // Logging in again from the login page would loop.
    return value === '/login' || value.startsWith('/login?') ? '/' : value;
}

/** The login page's address, returning to `path` afterwards and explaining why the user is there. */
export function loginPath(path: string, reason?: 'expired'): string {
    const params = new URLSearchParams();
    const next = safeRedirectPath(path);
    if (next !== '/') params.set('next', next);
    if (reason) params.set('reason', reason);
    const query = params.toString();
    return query ? `/login?${query}` : '/login';
}
