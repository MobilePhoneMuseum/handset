import Link from "next/link";
import type {Metadata} from "next";
import {HugeiconsIcon} from "@hugeicons/react";
import {FileNotFoundIcon, Home01Icon, QrCodeScanIcon} from "@hugeicons/core-free-icons";
import {Button} from "@/components/ui/button";
import {Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia} from "@/components/ui/empty";

export const metadata: Metadata = {
    title: "Page Not Found",
};

export default function NotFound() {
    return (
        <Empty>
            <EmptyHeader>
                <EmptyMedia variant="icon">
                    <HugeiconsIcon icon={FileNotFoundIcon}/>
                </EmptyMedia>
                <h1 className="font-heading text-lg font-semibold tracking-wider uppercase">Page not found</h1>
                <EmptyDescription>
                    There is nothing at this address. If you followed a label, try scanning it in Quick Scan.
                </EmptyDescription>
            </EmptyHeader>
            <EmptyContent className="flex-row flex-wrap justify-center">
                <Button nativeButton={false} render={<Link href="/"/>}>
                    <HugeiconsIcon icon={Home01Icon} data-icon="inline-start"/>
                    Home
                </Button>
                <Button variant="outline" nativeButton={false} render={<Link href="/quick-scan"/>}>
                    <HugeiconsIcon icon={QrCodeScanIcon} data-icon="inline-start"/>
                    Quick Scan
                </Button>
            </EmptyContent>
        </Empty>
    );
}
