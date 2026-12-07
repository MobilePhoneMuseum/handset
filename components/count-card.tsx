import {type ComponentProps, useCallback, useState, useSyncExternalStore} from "react";
import {HugeiconsIcon} from "@hugeicons/react";
import {Card, CardContent, CardDescription} from "@/components/ui/card";
import Link from "next/link";
import {Skeleton} from "./ui/skeleton";
import CountUp from "react-countup";
import {cn} from "@/lib/utils";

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
    /** The list the count is of; the card links to it. */
    href?: string;
    /** Secondary counts sit in line with their label, so the main ones stand out. */
    emphasis?: "primary" | "secondary";
};

export function CountCard({count, error, icon, label, loading, name, href, emphasis = "primary"}: CountCardProps) {
    const secondary = emphasis === "secondary";
    const formatCount = useCallback((value: number) => value.toLocaleString(), []);
    const prefersReducedMotion = useSyncExternalStore(subscribeToReducedMotion, getReducedMotionPreference, () => false);
    const [announcedCount, setAnnouncedCount] = useState<number | null>(null);
    const shouldAnimate = !prefersReducedMotion && count !== 0;
    const announceCount = useCallback(() => {
        if (count != null) setAnnouncedCount(count);
    }, [count]);

    const unavailable = `${name[0].toUpperCase() + name.slice(1)} count unavailable`;
    const loadingStatus = <span className="sr-only">Loading {name} count</span>;
    const number = count != null && (shouldAnimate ? (
        <CountUp start={0} end={count} duration={1} formattingFn={formatCount} onEnd={announceCount} preserveValue/>
    ) : formatCount(count));
    // Announced once the count settles, as the animated number is hidden from screen readers.
    const countStatus = count != null && (!shouldAnimate || announcedCount === count) && (
        <span className="sr-only" role="status" aria-live="polite">{formatCount(count)}</span>
    );
    const linkClassName = href && "transition-shadow group-hover/count:ring-primary/40";

    const card = secondary ? (
        // One line: the count reads as part of its label, so it doesn't compete with the main counts.
        // Card spacing sets the sides; the top and bottom are tighter still, as there's only one line.
        <Card className={cn("w-fit py-1.5 data-[size=sm]:[--card-spacing:--spacing(3)]", linkClassName)} size="sm">
            <CardContent>
                <CardDescription className="flex items-center gap-1.5">
                    <HugeiconsIcon icon={icon} className="size-4"/>
                    {loading ? (
                        // A div, as Skeleton is one (and so can't go in a span or p).
                        <div role="status" aria-live="polite">
                            <Skeleton aria-hidden="true" className="h-4 w-8"/>
                            {loadingStatus}
                        </div>
                    ) : error || count == null ? (
                        <>
                            <span aria-hidden="true" title={unavailable}>–</span>
                            <span className="sr-only" role="status" aria-live="polite">{unavailable}</span>
                        </>
                    ) : (
                        <span className="font-nokia-fc22 text-foreground">
                            <span aria-hidden="true">{number}</span>
                            {countStatus}
                        </span>
                    )}
                    {label}
                </CardDescription>
            </CardContent>
        </Card>
    ) : (
        <Card className={cn("w-fit min-w-36", linkClassName)} size="sm">
            <CardContent className="flex flex-col items-center gap-2 text-center">
                {loading ? (
                    // The size of a count, so the card doesn't change size when it arrives. A div, not a p, as
                    // Skeleton is a div: the browser would close a p around it, and the page wouldn't hydrate.
                    <div role="status" aria-live="polite">
                        <Skeleton aria-hidden="true" className="h-9 w-20"/>
                        {loadingStatus}
                    </div>
                ) : error || count == null ? (
                    <p className="text-sm font-medium text-muted-foreground" role="status" aria-live="polite">
                        {unavailable}
                    </p>
                ) : (
                    <>
                        <p aria-hidden="true" className="font-nokia-fc22 text-4xl leading-none">{number}</p>
                        {countStatus}
                    </>
                )}
                <CardDescription className="flex items-center gap-1">
                    <HugeiconsIcon icon={icon} className="size-4"/> {label}
                </CardDescription>
            </CardContent>
        </Card>
    );

    if (!href) return card;
    return (
        <Link href={href} className="group/count block outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {card}
        </Link>
    );
}
