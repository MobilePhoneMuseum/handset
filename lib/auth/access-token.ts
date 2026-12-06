"use client";

interface CachedToken {
    accessToken: string;
    expiresAt: number;
}

let cached: CachedToken | null = null;
let inflight: Promise<string | null> | null = null;
// Set once a token has been handed out, so a later missing token means the session ended rather than never began.
let hadToken = false;

/** Browser-side Directus access token, cached until close to expiry. Null when signed out. */
export function getAccessToken(): Promise<string | null> {
    if (cached && cached.expiresAt - Date.now() > 30_000) {
        return Promise.resolve(cached.accessToken);
    }
    inflight ??= fetch("/api/auth/token", {cache: "no-store"})
        .then(async (res) => {
            if (!res.ok) {
                cached = null;
                return null;
            }
            cached = await res.json();
            hadToken = true;
            return cached!.accessToken;
        })
        .catch(() => null)
        .finally(() => {
            inflight = null;
        });
    return inflight;
}

export function clearAccessToken() {
    cached = null;
}

/**
 * Whether a session this page was using has ended (expired or logged out elsewhere), checked by asking for a fresh
 * token. False for visitors who were never logged in.
 */
export async function hasSessionEnded(): Promise<boolean> {
    if (!hadToken) return false;
    clearAccessToken();
    return (await getAccessToken()) === null;
}
