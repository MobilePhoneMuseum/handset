'use client';
import {useRouter} from 'next/navigation';
import {useState} from 'react';
import {useApolloClient} from '@apollo/client/react';
import {toast} from "@/components/ui/toast";
import AuthForm from "@/components/auth-form";
import {authClient} from "@/lib/auth/auth-client";
import {clearAccessToken} from "@/lib/auth/access-token";
import type {SsoProvider} from "@/lib/auth/sso";

interface Data {
    email?: string;
    password?: string;
    otp?: string;
}

interface LoginFormProps {
    providers?: SsoProvider[];
    disableDefault?: boolean;
    initialError?: string;
    /** A path on this site to go to after logging in. */
    redirectTo?: string;
}

export default function LoginForm({
                                      providers = [],
                                      disableDefault,
                                      initialError = '',
                                      redirectTo = '/'
                                  }: LoginFormProps) {
    const router = useRouter();
    const apolloClient = useApolloClient();
    const [error, setError] = useState(initialError);
    const [showOtp, setShowOtp] = useState(false);
    const [pending, setPending] = useState(false);

    const handleFormSubmit = async (data: Data) => {
        setError('');
        setPending(true);
        try {
            const result = await authClient.signIn.credentials({
                email: data.email || '',
                password: data.password || '',
                otp: data.otp,
            });
            if (result?.error) {
                handleError(result.error);
                return;
            }

            // Soft navigation keeps the Apollo cache; drop anything cached for the previous user.
            clearAccessToken();
            await apolloClient.clearStore();
            toast.add({type: 'success', description: 'Logged in'});
            router.push(redirectTo);
            router.refresh();
        } catch (err) {
            handleError((err ?? {}) as { message?: string; code?: string });
        }
    };

    // Errors show once, in the form; an OTP request just reveals the OTP field. On success the button stays busy
    // until the next page replaces this one.
    const handleError = ({message, code}: { message?: string; code?: string }) => {
        setPending(false);
        if (code === 'INVALID_OTP') setShowOtp(true);
        else setError(message || 'Unknown error occurred; please try again');
    };

    return (
        <AuthForm
            title="Log In"
            error={error}
            showOtp={showOtp}
            onSubmit={handleFormSubmit}
            pending={pending}
            buttonText={showOtp ? "Verify & Log In" : "Log In"}
            providers={providers}
            disableDefault={disableDefault}
        />
    );
}
