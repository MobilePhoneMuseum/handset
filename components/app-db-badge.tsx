import {Badge} from "@/components/ui/badge";
import {HugeiconsIcon} from "@hugeicons/react"
import {AlertDiamondIcon} from "@hugeicons/core-free-icons";
import {cn} from "@/lib/utils";
import env from "@/lib/env";

const sizes = {
    default: "gap-2 px-3 py-1.5 has-data-[icon=inline-start]:pl-3 text-lg",
    sm: "gap-1 px-1.5 py-0.5 has-data-[icon=inline-start]:pl-1.5 text-[10px]",
}

export function AppDbBadge({size = "default", className}: { size?: keyof typeof sizes, className?: string }) {
    if (env.isProduction || process.env.NEXT_PUBLIC_DIRECTUS_API != "https://cms.mobilephonemuseum.com") return null;

    return (
        <Badge
            className={cn(
                "h-auto rounded-sm bg-red-800 [&>svg]:size-[1em]! font-semibold uppercase tracking-wide text-yellow-600 dark:text-orange-200",
                sizes[size],
                className,
            )}>
            <HugeiconsIcon icon={AlertDiamondIcon} data-icon="inline-start"/>
            PRODUCTION DB!
        </Badge>
    );
}
