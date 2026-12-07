import {Skeleton} from "@/components/ui/skeleton";

// Shown while a page's code loads on navigation; pages show their own skeletons while their data loads.
export default function Loading() {
    return (
        <div role="status" aria-label="Loading page" className="space-y-6">
            <div aria-hidden="true" className="flex items-center gap-2 py-2 pl-2">
                <Skeleton className="size-7 rounded-none sm:size-8 lg:size-10"/>
                <Skeleton className="h-8 w-48 rounded-none sm:h-9 lg:h-10"/>
            </div>
            <div aria-hidden="true" className="space-y-3 px-2">
                <Skeleton className="h-9 w-full max-w-sm rounded-none"/>
                <Skeleton className="h-64 w-full rounded-none"/>
            </div>
        </div>
    );
}
