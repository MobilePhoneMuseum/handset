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
}

export default function LoginForm({providers = [], disableDefault, initialError = ''}: LoginFormProps) {
    const router = useRouter();
    const apolloClient = useApolloClient();
    const [error, setError] = useState(initialError);
    const [showOtp, setShowOtp] = useState(false);

    const handleFormSubmit = async (data: Data) => {
        setError('');
        await toast.promise(
            new Promise<{ name: string }>(async (resolve, reject) => {
                try {
                    const result = await authClient.signIn.credentials({
                        email: data.email || '',
                        password: data.password || '',
                        otp: data.otp,
                    });

                    if (result?.error) {
                        const err = result.error;
                        const errMsg = err.message || 'Unknown error occurred; please try again';
                        const errCode = err.code;

                        if (errCode === 'INVALID_OTP') {
                            setShowOtp(true);
                        } else {
                            setError(errMsg);
                        }
                        reject(errMsg);
                        return;
                    }

                    // Soft navigation keeps the Apollo cache; drop anything cached for the previous user.
                    clearAccessToken();
                    await apolloClient.clearStore();
                    resolve({name: "Log in"});
                    router.push('/');
                    router.refresh();
                } catch (err) {
                    const {message, code} = (err ?? {}) as { message?: string; code?: string };
                    const errMsg = message || 'Unknown error occurred; please try again';
                    const errCode = code;
                    if (errCode === 'INVALID_OTP') {
                        setShowOtp(true);
                    } else {
                        setError(errMsg);
                    }
                    reject(errMsg);
                }
            }),
            {
                loading: "Logging in...",
                success: "Logged in",
                error: (err: string) => `Log in failed: ${err}`,
            }
        );
    };

    return (
        <AuthForm
            title="Log In to MPM Directus"
            error={error}
            showOtp={showOtp}
            onSubmit={handleFormSubmit}
            buttonText={showOtp ? "Verify & Login" : "Login"}
            providers={providers}
            disableDefault={disableDefault}
        />
    );
}
