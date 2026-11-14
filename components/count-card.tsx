import type {ComponentProps} from "react";
import {HugeiconsIcon} from "@hugeicons/react";
import {Card, CardContent, CardDescription} from "@/components/ui/card";
import {Spinner} from "./ui/spinner";

type CountCardProps = {
    count: number | null | undefined;
    error: boolean;
    icon: ComponentProps<typeof HugeiconsIcon>["icon"];
    label: string;
    loading: boolean;
    name: string;
};

export function CountCard({count, error, icon, label, loading, name}: CountCardProps) {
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
                    <p className="font-nokia-fc22 text-4xl leading-none" role="status" aria-live="polite">
                        {count.toLocaleString()}
                    </p>
                )}
                <CardDescription className="flex items-center gap-1">
                    <HugeiconsIcon icon={icon} className="size-4"/> {label}
                </CardDescription>
            </CardContent>
        </Card>
    );
}