"use client"

import {galanoGrotesque, nokiaFC22} from "@/app/home-fonts";
import {cn} from "@/lib/utils";
import {useSession} from "@/lib/auth/auth-client";
import {Button} from "@/components/ui/button";
import {ButtonGroup, ButtonGroupText} from "@/components/ui/button-group";
import Link from "next/link";
import {HugeiconsIcon} from "@hugeicons/react";
import {
    Contact02Icon,
    FlipPhoneIcon,
    LandPlotIcon,
    PackageIcon,
    PlusSignCircleIcon,
    QrCodeScanIcon,
    UserIcon,
} from "@hugeicons/core-free-icons";
import {Kbd, KbdGroup} from "@/components/ui/kbd";
import {AppEnvBadge} from "@/components/app-env-badge";
import {SiteLogo} from "@/components/site-brand";
import {AppDbBadge} from "@/components/app-db-badge";
import {CountCard} from "@/components/count-card";
import {useQuery} from "@apollo/client/react";
import {parse} from "graphql";
import type {TypedDocumentNode} from "@graphql-typed-document-node/core";
import * as React from "react";

// Each count is its own query, so one failing (e.g. no permission on a collection) leaves the others showing.
type CountQueryResult = Record<string, Array<{ count: { id: number | null } | null } | null> | null>;

function countQuery(operation: string, field: string) {
    return parse(`query ${operation} { ${field} { count { id } } }`) as TypedDocumentNode<CountQueryResult, Record<string, never>>;
}

// Products and Models lead; Assets and Locations follow, as smaller one-line counts.
const homeCounts = [
    {
        name: 'product', label: 'Products', icon: FlipPhoneIcon, href: '/products', emphasis: 'primary',
        field: 'product_aggregated', query: countQuery('ProductCount', 'product_aggregated'),
    },
    // Models have no list page here, so their card isn't a link.
    {
        name: 'model', label: 'Models', icon: Contact02Icon, href: undefined, emphasis: 'primary',
        field: 'model_aggregated', query: countQuery('ModelCount', 'model_aggregated'),
    },
    {
        name: 'asset', label: 'Assets', icon: PackageIcon, href: '/assets', emphasis: 'secondary',
        field: 'asset_aggregated', query: countQuery('AssetCount', 'asset_aggregated'),
    },
    {
        name: 'location', label: 'Locations', icon: LandPlotIcon, href: '/locations', emphasis: 'secondary',
        field: 'archive_location_aggregated', query: countQuery('LocationCount', 'archive_location_aggregated'),
    },
] as const;

function HomeCount({count: {name, label, icon, href, emphasis, field, query}}: { count: (typeof homeCounts)[number] }) {
    const {data, loading, error} = useQuery(query, {fetchPolicy: "network-only"});
    const count = data?.[field]?.[0]?.count?.id;
    return (
        <CountCard count={count} error={Boolean(error)} icon={icon} label={label} loading={loading} name={name}
                   href={href} emphasis={emphasis}/>
    );
}

export default function HomeHero() {
    const {data: session, isPending} = useSession();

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
                    <>
                        {/* The rows sit in one column, so the space between them matches the space between cards. */}
                        <div className="mt-6 flex flex-col items-center gap-3">
                            <div className="flex flex-wrap items-start justify-center gap-3">
                                {homeCounts.filter((count) => count.emphasis === 'primary')
                                    .map((count) => <HomeCount key={count.name} count={count}/>)}
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-3">
                                {homeCounts.filter((count) => count.emphasis === 'secondary')
                                    .map((count) => <HomeCount key={count.name} count={count}/>)}
                            </div>
                        </div>
                        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                            <Button size="lg" nativeButton={false} render={<Link href="/quick-scan"/>}>
                                <HugeiconsIcon icon={QrCodeScanIcon} data-icon="inline-start"/>
                                Quick Scan
                                <KbdGroup aria-hidden="true" className="pointer-coarse:hidden">
                                    <Kbd>G</Kbd><Kbd>S</Kbd>
                                </KbdGroup>
                            </Button>
                            <ButtonGroup aria-label="Create new">
                                <ButtonGroupText className="gap-1.5 border-border bg-primary">
                                    <HugeiconsIcon icon={PlusSignCircleIcon}/>
                                    New
                                </ButtonGroupText>
                                <Button size="lg" variant="outline" nativeButton={false}
                                        render={<Link href="/products/new"/>}>
                                    <HugeiconsIcon icon={FlipPhoneIcon} data-icon="inline-start"/>
                                    Product
                                </Button>
                                <Button size="lg" variant="outline" nativeButton={false}
                                        render={<Link href="/assets/new"/>}>
                                    <HugeiconsIcon icon={PackageIcon} data-icon="inline-start"/>
                                    Asset
                                </Button>
                            </ButtonGroup>
                        </div>
                    </>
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
