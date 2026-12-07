import * as React from 'react';
import {FormEvent, useState} from 'react';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from "./ui/card";
import {Field, FieldGroup, FieldLabel} from "./ui/field";
import {Input} from "@/components/ui/input";
import {Button} from "@/components/ui/button";
import {cn} from "@/lib/utils";
import {Alert, AlertTitle} from "./ui/alert";
import {Loading03Icon, Login01Icon, UserWarning01Icon} from "@hugeicons/core-free-icons";
import {HugeiconsIcon} from "@hugeicons/react";
import {InputOTP, InputOTPGroup, InputOTPSlot} from "./ui/input-otp";
import {AppDbBadge} from "@/components/app-db-badge";
import {Separator} from "./ui/separator";
import type {SsoProvider} from "@/lib/auth/sso";

interface Data {
    email: string;
    password: string;
    otp?: string;
}

interface AuthFormProps {
    title: string;
    error?: string;
    buttonText: string;
    onSubmit: (data: Data) => void;
    /** A submission is in progress: the button shows it and further submits are ignored. */
    pending?: boolean;
    pendingText?: string;
    className?: string;
    showOtp?: boolean;
    providers?: SsoProvider[];
    /** Directus has disabled email and password login. */
    disableDefault?: boolean;
}

export default function AuthForm({
                                     title,
                                     error,
                                     buttonText,
                                     onSubmit,
                                     pending = false,
                                     pendingText = "Logging In...",
                                     className,
                                     showOtp,
                                     providers = [],
                                     disableDefault,
                                     ...props
                                 }: AuthFormProps) {
    const [formData, setFormData] = useState({
        email: '',
        password: '',
        otp: '',
    });

    const isOtpVisible = showOtp !== undefined ? showOtp : Boolean(error && /otp/i.test(error));

    const handleFormSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (pending) return;
        onSubmit(formData);
    };

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value,
        });
    };

    return (
        <div className={cn("flex flex-col gap-6", className)} {...props}>
            <Card>
                <CardHeader>
                    <CardTitle><h1>{title || "Log In"}</h1></CardTitle>
                    <CardDescription>
                        Use your <b>Directus</b> credentials.
                        <AppDbBadge size="sm"/>
                    </CardDescription>
                </CardHeader>
                {error ?
                    <CardContent>
                        <Alert variant="destructive" className="max-w-md">
                            <HugeiconsIcon icon={UserWarning01Icon} strokeWidth={2}/>
                            <AlertTitle>{error}</AlertTitle>
                        </Alert>
                    </CardContent> : null
                }
                {providers.length > 0 ?
                    <CardContent>
                        <FieldGroup>
                            {providers.map((provider) => (
                                <Field key={provider.name}>
                                    <Button
                                        variant="outline"
                                        nativeButton={false}
                                        render={<a
                                            href={`/api/auth/sign-in/sso?provider=${encodeURIComponent(provider.name)}`}/>}
                                    >
                                        <HugeiconsIcon icon={Login01Icon} strokeWidth={2}/>
                                        Log in with {provider.label}
                                    </Button>
                                </Field>
                            ))}
                        </FieldGroup>
                    </CardContent> : null
                }
                {providers.length > 0 && !disableDefault ?
                    <CardContent>
                        <div className="flex items-center gap-3 text-xs text-muted-foreground uppercase">
                            <Separator className="flex-1"/>
                            or
                            <Separator className="flex-1"/>
                        </div>
                    </CardContent> : null
                }
                {disableDefault ? null : <CardContent>
                    <form onSubmit={handleFormSubmit}>
                        <FieldGroup>
                            <Field>
                                <div className="flex items-center">
                                    <FieldLabel htmlFor="email">Email</FieldLabel>
                                </div>
                                <Input
                                    id="email"
                                    name="email"
                                    type="email"
                                    placeholder="me@example.com"
                                    autoComplete="username"
                                    autoCapitalize="none"
                                    value={formData.email}
                                    onChange={handleInputChange}
                                    required
                                />
                            </Field>
                            <Field>
                                <div className="flex items-center">
                                    <FieldLabel htmlFor="password">Password</FieldLabel>
                                </div>
                                <Input id="password" name="password" type="password" autoComplete="current-password"
                                       value={formData.password}
                                       onChange={handleInputChange} required/>
                            </Field>
                            {isOtpVisible ? (
                                <Field>
                                    <div className="flex items-center justify-between">
                                        <FieldLabel htmlFor="otp">OTP</FieldLabel>
                                    </div>
                                    <InputOTP maxLength={6} name="otp"
                                              id="otp"
                                              value={formData.otp}
                                              onChange={(value) => setFormData((prev) => ({...prev, otp: value}))}>
                                        <InputOTPGroup>
                                            <InputOTPSlot index={0}/>
                                            <InputOTPSlot index={1}/>
                                            <InputOTPSlot index={2}/>
                                            <InputOTPSlot index={3}/>
                                            <InputOTPSlot index={4}/>
                                            <InputOTPSlot index={5}/>
                                        </InputOTPGroup>
                                    </InputOTP>
                                </Field>
                            ) : null}
                            <Field>
                                <Button type="submit" disabled={pending} aria-busy={pending}>
                                    {pending && <HugeiconsIcon icon={Loading03Icon} data-icon="inline-start"
                                                               className="animate-spin"/>}
                                    {pending ? pendingText : buttonText || "Log In"}
                                </Button>
                            </Field>
                        </FieldGroup>
                    </form>
                </CardContent>}
            </Card>
        </div>
    )
}