import {type ComponentProps, useCallback, useState, useSyncExternalStore} from "react";
import {HugeiconsIcon} from "@hugeicons/react";
import {Card, CardContent, CardDescription} from "@/components/ui/card";
import {Spinner} from "./ui/spinner";
import CountUp from "react-countup";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeToReducedMotion(onChange: () => void) {
    const mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY);
    mediaQuery.addEventListener("change", onChange);
    return () => mediaQuery.removeEventListener("change", onChange);
}

function getReducedMotionPreference() {
    return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

type CountCardProps = {
    count: number | null | undefined;
    error: boolean;
    icon: ComponentProps<typeof HugeiconsIcon>["icon"];
    label: string;
    loading: boolean;
    name: string;
};

export function CountCard({count, error, icon, label, loading, name}: CountCardProps) {
    const formatCount = useCallback((value: number) => value.toLocaleString(), []);
    const prefersReducedMotion = useSyncExternalStore(subscribeToReducedMotion, getReducedMotionPreference, () => false);
    const [announcedCount, setAnnouncedCount] = useState<number | null>(null);
    const shouldAnimate = !prefersReducedMotion && count !== 0;
    const announceCount = useCallback(() => {
        if (count != null) setAnnouncedCount(count);
    }, [count]);

    return (
        <Card className="w-fit min-w-36" size="sm">
            <CardContent className="flex flex-col items-center gap-2 text-center">
                {loading ? (
                    <p className="text-sm font-medium text-muted-foreground" role="status" aria-live="polite">
                        <Spinner className="size-8"/>
                    </p>
                ) : error || count == null ? (
                    <p className="text-sm font-medium text-muted-foreground" role="status" aria-live="polite">
                        {name[0].toUpperCase() + name.slice(1)} count unavailable
                    </p>
                ) : (
                    <>
                        <p aria-hidden="true" className="font-nokia-fc22 text-4xl leading-none">
                            {shouldAnimate ? (
                                <CountUp start={0} end={count} duration={1} formattingFn={formatCount}
                                         onEnd={announceCount} preserveValue/>
                            ) : formatCount(count)}
                        </p>
                        {(!shouldAnimate || announcedCount === count) && (
                            <p className="sr-only" role="status" aria-live="polite">{formatCount(count)}</p>
                        )}
                    </>
                )}
                <CardDescription className="flex items-center gap-1">
                    <HugeiconsIcon icon={icon} className="size-4"/> {label}
                </CardDescription>
            </CardContent>
        </Card>
    );
}