'use client';

import React from 'react';
import Link from 'next/link';
import {HugeiconsIcon} from '@hugeicons/react';
import {ArrowLeft01Icon, PackageIcon,} from '@hugeicons/core-free-icons';

import PageHeadbar from '@/components/page-headbar';
import {Button} from '@/components/ui/button';
import {AssetCreateForm} from '@/components/assets/asset-create-form';


export default function NewAssetPage() {
    return (
        <div className="space-y-6 pb-12">
            <PageHeadbar
                title="New Asset"
                icon={<HugeiconsIcon icon={PackageIcon}/>}
            >
                <div className="flex items-center gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5"
                        nativeButton={false}
                        render={<Link href="/assets"/>}
                    >
                        <HugeiconsIcon icon={ArrowLeft01Icon} className="size-4"/>
                        Back to Assets
                    </Button>
                </div>
            </PageHeadbar>

            <div className="px-2">
                <AssetCreateForm/>
            </div>
        </div>
    );
}
