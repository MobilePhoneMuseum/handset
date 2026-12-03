import {getDirectusApiUrl} from "@/lib/directus-url";
import {type DirectusAuthProvider, selectSsoProviders, type SsoProvider} from "./sso";

export interface SsoConfig {
    providers: SsoProvider[];
    /** Directus's AUTH_DISABLE_DEFAULT: hide the email and password form. */
    disableDefault: boolean;
}

// Raw fetch rather than the SDK's readProviders(), which drops the top-level `disableDefault`.
async function fetchProviders(sessionOnly: boolean) {
    const res = await fetch(getDirectusApiUrl(sessionOnly ? "/auth?sessionOnly" : "/auth"), {
        next: {revalidate: 300},
    });
    if (!res.ok) throw new Error(`Directus returned ${res.status} listing auth providers`);
    return (await res.json()) as { data?: DirectusAuthProvider[]; disableDefault?: boolean };
}

/** SSO providers Handset can use. Falls back to password login only if Directus can't be reached. */
export async function getSsoConfig(): Promise<SsoConfig> {
    try {
        const [all, sessionOnly] = await Promise.all([fetchProviders(false), fetchProviders(true)]);
        const providers = selectSsoProviders(all.data ?? [], sessionOnly.data ?? []);
        return {
            providers,
            // Never hide the password form when Handset has no SSO provider to offer instead.
            disableDefault: Boolean(all.disableDefault) && providers.length > 0,
        };
    } catch {
        return {providers: [], disableDefault: false};
    }
}
