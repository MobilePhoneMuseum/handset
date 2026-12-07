"use client"

import {galanoGrotesque, nokiaFC22} from "@/app/home-fonts";
import {cn} from "@/lib/utils";
import {useSession} from "@/lib/auth/auth-client";
import {Button} from "@/components/ui/button";
import Link from "next/link";
import {HugeiconsIcon} from "@hugeicons/react";
import {Contact02Icon, FlipPhoneIcon, UserIcon} from "@hugeicons/core-free-icons";
import {AppEnvBadge} from "@/components/app-env-badge";
import {SiteLogo} from "@/components/site-brand";
import {AppDbBadge} from "@/components/app-db-badge";
import {CountCard} from "@/components/count-card";
import {useQuery} from "@apollo/client/react";
import {parse} from "graphql";
import type {TypedDocumentNode} from "@graphql-typed-document-node/core";
import * as React from "react";

type ProductCountQueryResult = {
    product_aggregated: Array<{
        count: {
            id: number | null;
        } | null;
    } | null> | null;
};

type ModelCountQueryResult = {
    model_aggregated: Array<{
        count: {
            id: number | null;
        } | null;
    } | null> | null;
};

const PRODUCT_COUNT_QUERY = parse(/* GraphQL */ `
    query ProductCount {
        product_aggregated {
            count {
                id
            }
        }
    }
`) as TypedDocumentNode<ProductCountQueryResult, Record<string, never>>;

const MODEL_COUNT_QUERY = parse(/* GraphQL */ `
    query ModelCount {
        model_aggregated {
            count {
                id
            }
        }
    }
`) as TypedDocumentNode<ModelCountQueryResult, Record<string, never>>;

export default function HomeHero() {
    const {data: session, isPending} = useSession();
    const {data, loading, error} = useQuery(PRODUCT_COUNT_QUERY, {
        skip: !session?.user,
        fetchPolicy: "network-only",
    });
    const {data: modelData, loading: modelLoading, error: modelError} = useQuery(MODEL_COUNT_QUERY, {
        skip: !session?.user,
        fetchPolicy: "network-only",
    });
    const productCount = data?.product_aggregated?.[0]?.count?.id;
    const modelCount = modelData?.model_aggregated?.[0]?.count?.id;

    return (
        <div
            className={cn("@container mx-auto flex w-full max-w-3xl flex-1 items-center justify-center py-8", nokiaFC22.variable)}>
            <div className="w-full text-center">
                <h1 className="mx-5 flex items-center justify-center gap-[0.12em] whitespace-nowrap font-nokia-fc22 font-black uppercase text-[min(16cqw,6rem)] leading-none">
                    <SiteLogo className="size-[1em] -mr-2"/>
                    Handset
                </h1>
                <p className="mt-8 text-xl font-semibold font-mono tracking-tight text-balance sm:text-2xl">
                    A suite of tools for the <span
                    className={galanoGrotesque.className}>Mobile Phone Museum</span> librarian.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-2">
                    <AppEnvBadge/>
                    <AppDbBadge/>
                </div>
                {session?.user && (
                    <div className="mt-6 flex flex-wrap items-start justify-center gap-3">
                        <CountCard count={productCount} error={Boolean(error)} icon={FlipPhoneIcon} label="Products"
                                   loading={loading} name="product"/>
                        <CountCard count={modelCount} error={Boolean(modelError)} icon={Contact02Icon} label="Models"
                                   loading={modelLoading} name="model"/>
                    </div>
                )}
                {/* Holds the button's space until the session is known, rather than offering a log in to librarians already logged in. */}
                {isPending && <div aria-hidden="true" className="mt-10 h-10"/>}
                {!isPending && !session?.user && (
                    <div className="mt-10 flex items-center justify-center gap-x-6">
                        <Button render={<Link href="/login"/>} nativeButton={false} size="lg" className="gap-2">
                            <HugeiconsIcon icon={UserIcon} className="size-4"/>
                            Librarian Log In
                        </Button>
                    </div>
                )}
            </div>
        </div>
    )
}
