import Link from "next/link";
import {HugeiconsIcon} from "@hugeicons/react";
import {HoldPhoneIcon} from "@hugeicons/core-free-icons";
import {AppEnvBadge} from "@/components/app-env-badge";
import {cn} from "@/lib/utils";

interface SiteBrandProps {
    className?: string
    // Below md, show only the logo icon.
    compact?: boolean
}

export function SiteBrand({className, compact = false}: SiteBrandProps) {
    return (
        <div className={cn("flex items-center gap-1 lg:gap-2", className)}>
            <Link href="/" aria-label="Handset">
                <span className="flex items-center gap-2">
                    <HugeiconsIcon icon={HoldPhoneIcon} strokeWidth={2}
                                   className={cn("size-5!", compact ? "md:-mr-2" : "-mr-2")}/>
                    <span className={cn("text-base font-nokia-fc22 font-black uppercase",
                        compact && "max-md:hidden")}>Handset</span>
                </span>
            </Link>
            <AppEnvBadge size="sm" className={cn("ml-auto", compact && "max-md:hidden")}/>
        </div>
    )
}
