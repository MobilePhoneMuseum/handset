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
        <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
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
