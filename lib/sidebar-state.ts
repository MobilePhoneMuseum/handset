// Match SIDEBAR_COOKIE_NAME and SIDEBAR_COOKIE_MAX_AGE in components/ui/sidebar.tsx, which doesn't export them.
// Kept out of a "use client" module so the root layout can read the cookie on the server.
export const SIDEBAR_COOKIE_NAME = "sidebar_state"
export const SIDEBAR_COOKIE_MAX_AGE = 60 * 60 * 24 * 7
