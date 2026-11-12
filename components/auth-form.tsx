import * as React from 'react';
import {FormEvent, useState} from 'react';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from "./ui/card";
import {Field, FieldGroup, FieldLabel} from "./ui/field";
import {Input} from "@/components/ui/input";
import {Button} from "@/components/ui/button";
import {cn} from "@/lib/utils";
import {Alert, AlertTitle} from "./ui/alert";
import {UserWarning01Icon} from "@hugeicons/core-free-icons";
import {HugeiconsIcon} from "@hugeicons/react";
import {InputOTP, InputOTPGroup, InputOTPSlot} from "./ui/input-otp";
import {AppDbBadge} from "@/components/app-db-badge";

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
    className?: string;
    showOtp?: boolean;
}

export default function AuthForm({
                                     title,
                                     error,
                                     buttonText,
                                     onSubmit,
                                     className,
                                     showOtp,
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
                    <CardTitle>{title || "Login to MPM Directus"}</CardTitle>
                    <CardDescription>
                        Use <b>Directus</b> credentials, please.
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
                <CardContent>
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
                                    value={formData.email}
                                    onChange={handleInputChange}
                                    required
                                />
                            </Field>
                            <Field>
                                <div className="flex items-center">
                                    <FieldLabel htmlFor="password">Password</FieldLabel>
                                </div>
                                <Input id="password" name="password" type="password" value={formData.password}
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
                                <Button type="submit">{buttonText || "Login"}</Button>
                            </Field>
                        </FieldGroup>
                    </form>
                </CardContent>
            </Card>
        </div>
    )
}