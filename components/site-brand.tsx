import Link from "next/link";
import {AppEnvBadge} from "@/components/app-env-badge";
import {cn} from "@/lib/utils";

interface SiteBrandProps {
    className?: string
    // Below md, show only the logo icon.
    compact?: boolean
}

// Masked so the logo takes the current text colour in both themes.
export function SiteLogo({className}: { className?: string }) {
    return (
        <span aria-hidden="true"
              className={cn("size-5 shrink-0 bg-current [mask:url(/icon.svg)_center/contain_no-repeat]", className)}/>
    )
}

export function SiteBrand({className, compact = false}: SiteBrandProps) {
    return (
        <div className={cn("flex items-center gap-1 lg:gap-2", className)}>
            <Link href="/" aria-label="Handset">
                <span className="flex items-center gap-2">
                    <SiteLogo className={compact ? "md:-mr-2" : "-mr-2"}/>
                    <span className={cn("text-base font-nokia-fc22 font-black uppercase",
                        compact && "max-md:hidden")}>Handset</span>
                </span>
            </Link>
            <AppEnvBadge size="sm" className={cn("ml-auto", compact && "max-md:hidden")}/>
        </div>
    )
}
