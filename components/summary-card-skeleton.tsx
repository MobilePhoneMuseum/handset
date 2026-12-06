import {Card, CardContent, CardHeader} from '@/components/ui/card';
import {Skeleton} from '@/components/ui/skeleton';

/** Stands in for a product, asset or location summary card while it loads, in the same two-column layout. */
export function SummaryCardSkeleton({label, fieldCount = 5}: { label: string; fieldCount?: number }) {
    return (
        <Card role="status" aria-label={label}>
            <div aria-hidden="true" className="contents">
                <CardHeader>
                    <Skeleton className="h-6 w-1/2 rounded-none"/>
                </CardHeader>
                <CardContent>
                    <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
                        {Array.from({length: fieldCount}, (_, index) => (
                            <div key={index} className="space-y-2 last:sm:col-span-2">
                                <Skeleton className="h-4 w-24 rounded-none"/>
                                <Skeleton className="h-6 w-3/4 rounded-none"/>
                            </div>
                        ))}
                    </div>
                </CardContent>
            </div>
        </Card>
    );
}
