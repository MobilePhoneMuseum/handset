import LoginForm from "@/components/login/form";
import type {Metadata} from "next";
import {getSsoConfig} from "@/lib/auth/sso-providers";
import {ssoErrorMessage} from "@/lib/auth/sso";

export const metadata: Metadata = {
    title: "Directus Login",
    description: "Log in to Handset.",
};

export default async function Page({searchParams}: { searchParams: Promise<{ error?: string }> }) {
    const [{providers, disableDefault}, {error}] = await Promise.all([getSsoConfig(), searchParams]);

    return (
        // Fills the layout's content area rather than the viewport, which would always scroll under the site header.
        <div className="flex w-full flex-1 items-center justify-center p-2 sm:p-6 md:p-10">
            <div className="w-full max-w-sm">
                <LoginForm
                    providers={providers}
                    disableDefault={disableDefault}
                    initialError={ssoErrorMessage(error)}
                />
            </div>
        </div>
    )
}
