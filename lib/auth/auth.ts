import {betterAuth, type GenericEndpointContext} from "better-auth";
import {symmetricDecrypt, symmetricEncrypt} from "better-auth/crypto";
import {APIError, createAuthEndpoint, createAuthMiddleware, sessionMiddleware} from "better-auth/api";
import {nextCookies} from "better-auth/next-js";
import {setSessionCookie} from "better-auth/cookies";
import {customSession} from "better-auth/plugins";
import {directus, login} from "@/services/directus";
import {readMe} from "@directus/sdk";
import {z} from "zod";
import type {UserSession} from "./types";
import {
    getAuthSecret,
    needsRefresh,
    refreshDirectusTokens,
    revokeDirectusRefreshToken,
    sealTokens,
    SESSION_MAX_AGE_S,
    TOKEN_COOKIE,
    tokenCookieOptions,
    unsealTokens,
} from "./tokens";
import {isValidProviderName, safeCallbackPath, SSO_STATE_COOKIE, SSO_STATE_MAX_AGE_S} from "./sso";
import {getSsoConfig} from "./sso-providers";

type ErrorWithCode = Error & { code?: string };

interface DirectusAuthData {
    access_token: string;
    refresh_token?: string;
    /** Milliseconds until the access token expires. */
    expires?: number;
}

interface SsoState {
    state: string;
    provider: string;
    callbackURL: string;
}

/** Load the Directus profile, then set the Better Auth session and sealed Directus token cookies. */
async function establishDirectusSession(ctx: GenericEndpointContext, authData: DirectusAuthData, fallbackEmail = "") {
    const api = directus(authData.access_token);
    const profile = await api
        .request(readMe({fields: ["id", "email", "first_name", "last_name", "avatar"]}))
        .catch(() => {
            throw new APIError("SERVICE_UNAVAILABLE", {
                code: "DIRECTUS_UNAVAILABLE",
                message: "Could not load your profile; please try again.",
            });
        });

    const email = profile.email || fallbackEmail;
    const now = new Date();
    const user = {
        id: profile.id,
        email,
        // Directus has already authenticated this user; there is no separate verification step.
        emailVerified: true,
        name: `${profile.first_name || ""} ${profile.last_name || ""}`.trim() || email,
        firstName: profile.first_name || "",
        lastName: profile.last_name || "",
        image: profile.avatar
            ? `${process.env.NEXT_PUBLIC_DIRECTUS_API}/assets/${profile.avatar}`
            : null,
        createdAt: now,
        updatedAt: now,
    };
    const session = {
        id: crypto.randomUUID(),
        userId: profile.id,
        token: crypto.randomUUID(),
        expiresAt: new Date(now.getTime() + SESSION_MAX_AGE_S * 1000),
        createdAt: now,
        updatedAt: now,
    };

    // Tokens go in their own encrypted httpOnly cookie, never into the session payload.
    ctx.setCookie(
        TOKEN_COOKIE,
        await sealTokens({
            accessToken: authData.access_token,
            refreshToken: authData.refresh_token || "",
            expiresAt: now.getTime() + (authData.expires || 15 * 60 * 1000),
        }),
        tokenCookieOptions
    );
    await setSessionCookie(ctx, {session, user});

    return {user, session};
}

/** Directus's SSO cookie; must match REFRESH_TOKEN_COOKIE_NAME on the Directus instance. */
const directusRefreshCookie = () => process.env.DIRECTUS_REFRESH_COOKIE_NAME || "directus_refresh_token";

const ssoStateCookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth",
    maxAge: SSO_STATE_MAX_AGE_S,
} as const;

export const directusAuthPlugin = () => ({
    id: "directus-auth",
    endpoints: {
        signInCredentials: createAuthEndpoint(
            "/sign-in/credentials",
            {
                method: "POST",
                body: z.object({
                    email: z.string(),
                    password: z.string(),
                    otp: z.string().optional(),
                }),
            },
            async (ctx) => {
                const {email, password, otp} = ctx.body;

                let authData;
                try {
                    authData = await login({email, password, otp});
                } catch (err) {
                    const {code, message} = err as ErrorWithCode;
                    if (code === "INVALID_OTP") {
                        throw new APIError("BAD_REQUEST", {code: "INVALID_OTP", message: "Invalid user OTP."});
                    }
                    if (code) {
                        throw new APIError("UNAUTHORIZED", {
                            code: "INVALID_CREDENTIALS",
                            message: message || "Invalid credentials.",
                        });
                    }
                    // No Directus error code: network failure, bad response, etc.
                    throw new APIError("SERVICE_UNAVAILABLE", {
                        code: "DIRECTUS_UNAVAILABLE",
                        message: "Could not reach the authentication service; please try again.",
                    });
                }

                const {user, session} = await establishDirectusSession(ctx, authData, email);
                return ctx.json({user, session, token: session.token});
            }
        ),
        /** Starts Directus SSO: Directus redirects back to /callback/sso once the provider has signed the user in. */
        signInSso: createAuthEndpoint(
            "/sign-in/sso",
            {
                method: "GET",
                query: z.object({
                    provider: z.string(),
                    callbackURL: z.string().optional(),
                }),
            },
            async (ctx) => {
                const {provider, callbackURL} = ctx.query;
                const {providers} = await getSsoConfig();
                if (!isValidProviderName(provider) || !providers.some((p) => p.name === provider)) {
                    throw ctx.redirect("/login?error=INVALID_PROVIDER");
                }

                const state = crypto.randomUUID();
                ctx.setCookie(
                    SSO_STATE_COOKIE,
                    await symmetricEncrypt({
                        key: getAuthSecret(),
                        data: JSON.stringify({
                            state,
                            provider,
                            callbackURL: safeCallbackPath(callbackURL),
                        } satisfies SsoState),
                    }),
                    ssoStateCookieOptions
                );

                // Must match AUTH_<PROVIDER>_REDIRECT_ALLOW_LIST; Directus ignores the query string when checking.
                const redirect = new URL(`${ctx.context.baseURL}/callback/sso`);
                redirect.searchParams.set("state", state);
                const login = new URL(`${process.env.NEXT_PUBLIC_DIRECTUS_API}/auth/login/${provider}`);
                login.searchParams.set("redirect", redirect.toString());
                throw ctx.redirect(login.toString());
            }
        ),
        /** Exchanges the refresh token Directus left in its SSO cookie for a Handset session. */
        callbackSso: createAuthEndpoint(
            "/callback/sso",
            {
                method: "GET",
                query: z.object({
                    state: z.string().optional(),
                    reason: z.string().optional(),
                }),
            },
            async (ctx) => {
                function fail(code: string): never {
                    throw ctx.redirect(`/login?error=${encodeURIComponent(code)}`);
                }

                const sealedState = ctx.getCookie(SSO_STATE_COOKIE);
                ctx.setCookie(SSO_STATE_COOKIE, "", {...ssoStateCookieOptions, maxAge: 0});

                // Directus drops our query string and appends ?reason=<code> when the provider login fails.
                if (ctx.query.reason) fail(ctx.query.reason);

                let expected: SsoState | null = null;
                try {
                    expected = sealedState
                        ? JSON.parse(await symmetricDecrypt({key: getAuthSecret(), data: sealedState}))
                        : null;
                } catch {
                    // Tampered or from an old secret: treated as missing.
                }
                if (!expected?.state || expected.state !== ctx.query.state) fail("INVALID_STATE");

                const cookieName = directusRefreshCookie();
                const refreshToken = ctx.getCookie(cookieName);
                if (!refreshToken) fail("MISSING_TOKEN");

                // Rotating the token here also invalidates the copy left in the shared-domain cookie.
                const tokens = await refreshDirectusTokens({refreshToken, accessToken: "", expiresAt: 0});
                ctx.setCookie(cookieName, "", {
                    path: "/",
                    maxAge: 0,
                    ...(process.env.DIRECTUS_COOKIE_DOMAIN ? {domain: process.env.DIRECTUS_COOKIE_DOMAIN} : {}),
                });
                if (!tokens) fail("INVALID_TOKEN");

                try {
                    await establishDirectusSession(ctx, {
                        access_token: tokens.accessToken,
                        refresh_token: tokens.refreshToken,
                        expires: tokens.expiresAt - Date.now(),
                    });
                } catch (err) {
                    fail((err as APIError).body?.code || "DIRECTUS_UNAVAILABLE");
                }

                throw ctx.redirect(safeCallbackPath(expected.callbackURL));
            }
        ),
        /** Returns a fresh Directus access token for browser-side calls. The refresh token stays server-side. */
        directusToken: createAuthEndpoint(
            "/token",
            {method: "GET", use: [sessionMiddleware]},
            async (ctx) => {
                let tokens = await unsealTokens(ctx.getCookie(TOKEN_COOKIE));
                if (!tokens) {
                    throw new APIError("UNAUTHORIZED", {message: "No Directus session."});
                }
                if (needsRefresh(tokens)) {
                    const refreshed = await refreshDirectusTokens(tokens);
                    if (!refreshed) {
                        ctx.setCookie(TOKEN_COOKIE, "", {...tokenCookieOptions, maxAge: 0});
                        throw new APIError("UNAUTHORIZED", {message: "Session expired; please log in again."});
                    }
                    tokens = refreshed;
                    ctx.setCookie(TOKEN_COOKIE, await sealTokens(tokens), tokenCookieOptions);
                }
                return ctx.json({accessToken: tokens.accessToken, expiresAt: tokens.expiresAt});
            }
        ),
    },
    hooks: {
        after: [
            {
                matcher: (ctx: { path?: string }) => ctx.path === "/sign-out",
                handler: createAuthMiddleware(async (ctx) => {
                    // Revoke the refresh token so a shared device can't resume this Directus session.
                    const tokens = await unsealTokens(ctx.getCookie(TOKEN_COOKIE));
                    if (tokens) await revokeDirectusRefreshToken(tokens);
                    ctx.setCookie(TOKEN_COOKIE, "", {...tokenCookieOptions, maxAge: 0});
                }),
            },
        ],
    },
});

export const auth = betterAuth({
    secret: getAuthSecret(),
    trustedOrigins: ["dev.handset.mobilephonemuseum.com"],
    baseURL: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
    session: {
        expiresIn: SESSION_MAX_AGE_S,
        // No database: the session lives entirely in an encrypted cookie.
        cookieCache: {
            enabled: true,
            maxAge: SESSION_MAX_AGE_S,
            strategy: "jwe",
        },
    },
    user: {
        additionalFields: {
            firstName: {type: "string", required: false},
            lastName: {type: "string", required: false},
        },
    },
    plugins: [
        directusAuthPlugin(),
        customSession(async ({user, session}) => {
            const {firstName, lastName} = user as typeof user & { firstName?: string; lastName?: string };
            const sessionUser: UserSession = {
                id: user.id,
                email: user.email,
                name: user.name,
                firstName: firstName || "",
                lastName: lastName || "",
                image: user.image || null,
            };
            return {user: sessionUser, session};
        }),
        // Must be last: plugins with after hooks that run later would set cookies it never forwards.
        nextCookies(),
    ],
});
