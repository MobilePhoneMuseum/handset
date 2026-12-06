"use client"

import Link from "next/link"
import {usePathname} from "next/navigation"
import {HugeiconsIcon} from "@hugeicons/react"
import {QrCodeScanIcon} from "@hugeicons/core-free-icons"
import {Button} from "@/components/ui/button"
import {useSession} from "@/lib/auth/auth-client"

/**
 * Quick Scan in one tap on phones, where the sidebar (and its Quick Scan link) is folded into a sheet. Hidden where
 * scanning already happens: Quick Scan itself and Audit Mode.
 */
export function HeaderQuickScanButton() {
    const {data: session} = useSession()
    const pathname = usePathname()

    if (!session?.user || pathname === "/quick-scan" || pathname?.endsWith("/audit")) return null

    return (
        <Button variant="ghost" size="sm" className="-mr-2 md:hidden" nativeButton={false}
                render={<Link href="/quick-scan"/>}>
            <HugeiconsIcon icon={QrCodeScanIcon} strokeWidth={2} data-icon="inline-start"/>
            Scan
        </Button>
    )
}
