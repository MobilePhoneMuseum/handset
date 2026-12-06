import {NextRequest, NextResponse} from 'next/server';
import {auth} from "@/lib/auth/auth";
import {
    needsRefresh,
    refreshDirectusTokens,
    sealTokens,
    TOKEN_COOKIE,
    tokenCookieOptions,
    unsealTokens,
} from "@/lib/auth/tokens";
import {loginPath} from "@/lib/auth/redirect";

// Specify protected and public routes
const publicRoutes = ['/login', '/signup', '/'];

// Expire the Directus token cookie and every Better Auth cookie so the client store shows logged out.
function clearAuthCookies(req: NextRequest, res: NextResponse) {
    res.cookies.set(TOKEN_COOKIE, '', {...tokenCookieOptions, maxAge: 0});
    for (const {name} of req.cookies.getAll()) {
        if (name.includes('better-auth')) {
            res.cookies.set(name, '', {path: '/', maxAge: 0});
        }
    }
    return res;
}

// Comes back to the requested page after logging in.
function loginUrl(req: NextRequest, reason?: 'expired') {
    const params = new URLSearchParams(req.nextUrl.search);
    // Client navigations add Next.js's cache-busting parameter, which isn't part of the page's address.
    params.delete('_rsc');
    const query = params.toString();
    return new URL(loginPath(req.nextUrl.pathname + (query ? `?${query}` : ''), reason), req.nextUrl);
}

// The session had Directus tokens that no longer work, so it has expired.
function redirectToLogin(req: NextRequest) {
    return clearAuthCookies(req, NextResponse.redirect(loginUrl(req, 'expired')));
}

export default async function proxy(req: NextRequest) {
    const path = req.nextUrl.pathname;
    const isPublicRoute = publicRoutes.includes(path);

    const session = await auth.api.getSession({headers: req.headers});

    if (!session?.user) {
        return isPublicRoute ? NextResponse.next() : NextResponse.redirect(loginUrl(req));
    }

    // Refresh the Directus token here, as server components can't set cookies.
    let tokens = await unsealTokens(req.cookies.get(TOKEN_COOKIE)?.value);

    if (path === '/login') {
        // Only bounce away from /login when the Directus tokens are usable, otherwise we loop.
        return tokens
            ? NextResponse.redirect(new URL('/', req.nextUrl))
            : clearAuthCookies(req, NextResponse.next());
    }

    if (!tokens) {
        return isPublicRoute ? NextResponse.next() : redirectToLogin(req);
    }
    if (!needsRefresh(tokens)) {
        return NextResponse.next();
    }

    const refreshed = await refreshDirectusTokens(tokens);
    if (!refreshed) {
        return isPublicRoute ? NextResponse.next() : redirectToLogin(req);
    }
    tokens = refreshed;

    const sealed = await sealTokens(tokens);
    // Make the new cookie visible to this request's server components as well as the browser.
    req.cookies.set(TOKEN_COOKIE, sealed);
    const res = NextResponse.next({request: {headers: new Headers(req.headers)}});
    res.cookies.set(TOKEN_COOKIE, sealed, tokenCookieOptions);
    return res;
}

// Routes Proxy should not run on. The manifest and icons are fetched without cookies, so must stay public.
export const config = {
    matcher: ['/((?!api|_next/static|_next/image|manifest\\.webmanifest|favicon\\.ico|.*\\.(?:png|svg)$).*)'],
};
