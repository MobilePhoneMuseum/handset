'use client';

import Link from 'next/link';
import {HugeiconsIcon} from '@hugeicons/react';
import {ArrowLeft01Icon, LandPlotIcon} from '@hugeicons/core-free-icons';

import PageHeadbar from '@/components/page-headbar';
import {Button} from '@/components/ui/button';
import {LocationCreateForm} from '@/components/locations/location-create-form';

export default function NewLocationPage() {
    return (
        <div className="space-y-6 pb-12">
            <PageHeadbar title="New Location" icon={<HugeiconsIcon icon={LandPlotIcon}/>}>
                <div className="flex items-center gap-2">
                    <Link href="/locations">
                        <Button variant="outline" size="sm" className="gap-1.5">
                            <HugeiconsIcon icon={ArrowLeft01Icon} className="size-4"/>
                            Back to Locations
                        </Button>
                    </Link>
                </div>
            </PageHeadbar>

            <div className="px-2">
                <LocationCreateForm/>
            </div>
        </div>
    );
}