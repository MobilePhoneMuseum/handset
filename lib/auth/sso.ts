/**
 * Directus SSO helpers. Kept free of framework imports so they can be unit tested directly.
 *
 * Handset only offers providers configured with `AUTH_<PROVIDER>_MODE=cookie`: Directus then sets
 * `directus_refresh_token` (on a shared parent domain in production), which the callback exchanges
 * server-side. Studio's session-mode providers are left alone.
 */

export interface DirectusAuthProvider {
    name: string;
    driver: string;
    label?: string | null;
    icon?: string | null;
}

export interface SsoProvider {
    name: string;
    label: string;
}

export const SSO_DRIVERS = ["oauth2", "openid", "saml"];

/** Short-lived cookie tying the callback to the browser that started the login. */
export const SSO_STATE_COOKIE = "sso_state";

/** Longer than Directus's default AUTH_<PROVIDER>_LOGIN_TIMEOUT of 5 minutes. */
export const SSO_STATE_MAX_AGE_S = 10 * 60;

/**
 * Cookie-mode SSO providers are listed by `GET /auth` but not by `GET /auth?sessionOnly`.
 */
export function selectSsoProviders(
    all: DirectusAuthProvider[],
    sessionOnly: DirectusAuthProvider[]
): SsoProvider[] {
    const sessionNames = new Set(sessionOnly.map((p) => p.name));
    return all
        .filter((p) => SSO_DRIVERS.includes(p.driver) && !sessionNames.has(p.name))
        .map((p) => ({name: p.name, label: p.label || p.name}));
}

/** Directus provider names come from AUTH_PROVIDERS; keep them to something safe to put in a URL path. */
export function isValidProviderName(name: string): boolean {
    return /^[a-z0-9_-]{1,64}$/i.test(name);
}

/** Only allow same-site relative paths after login, never `//host` or `/\host`. */
export function safeCallbackPath(path: string | undefined | null): string {
    if (!path || !path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\")) {
        return "/";
    }
    return path;
}

const ERROR_MESSAGES: Record<string, string> = {
    INVALID_CREDENTIALS: "No Directus user is linked to that account.",
    INVALID_PROVIDER: "That login provider is not available.",
    INVALID_TOKEN: "The login provider rejected the sign-in; please try again.",
    INVALID_STATE: "The login request expired or was started in another browser; please try again.",
    MISSING_TOKEN: "Directus did not return a session; please try again.",
    SERVICE_UNAVAILABLE: "The login provider is unavailable; please try again.",
    DIRECTUS_UNAVAILABLE: "Could not reach the authentication service; please try again.",
};

export function ssoErrorMessage(reason: string | undefined | null): string {
    if (!reason) return "";
    return ERROR_MESSAGES[reason] || "Single sign-on failed; please try again.";
}
