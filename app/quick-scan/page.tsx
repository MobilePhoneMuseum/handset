import {QuickScan} from "@/components/quick-scan/quick-scan";
import type {Metadata} from "next";

export const metadata: Metadata = {
    title: "Quick Scan",
};

export default function QuickScanPage() {
    return (
        <QuickScan/>
    );
}
