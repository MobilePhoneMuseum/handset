import LoginForm from "@/components/login/form";
import type {Metadata} from "next";
import {getSsoConfig} from "@/lib/auth/sso-providers";
import {ssoErrorMessage} from "@/lib/auth/sso";
import {safeRedirectPath} from "@/lib/auth/redirect";

export const metadata: Metadata = {
    title: "Log In",
    description: "Log in to Handset.",
};

export default async function Page({searchParams}: {
    searchParams: Promise<{ error?: string; next?: string; reason?: string }>
}) {
    const [{providers, disableDefault}, {error, next, reason}] = await Promise.all([getSsoConfig(), searchParams]);
    const initialError = reason === 'expired' ? 'Your session has expired. Log in again to carry on.' : ssoErrorMessage(error);

    return (
        // Fills the layout's content area rather than the viewport, which would always scroll under the site header.
        <div className="flex w-full flex-1 items-center justify-center p-2 sm:p-6 md:p-10">
            <div className="w-full max-w-sm">
                <LoginForm
                    providers={providers}
                    disableDefault={disableDefault}
                    initialError={initialError}
                    redirectTo={safeRedirectPath(next)}
                />
            </div>
        </div>
    )
}
