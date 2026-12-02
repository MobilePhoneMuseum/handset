import {LocationAudit} from "@/components/audit/location-audit";
import type {Metadata} from "next";

export const metadata: Metadata = {
    title: "Audit Location",
};

export default async function LocationAuditPage({params}: { params: Promise<{ id: string }> }) {
    const {id} = await params;
    return (
        <LocationAudit locationId={id}/>
    );
}
