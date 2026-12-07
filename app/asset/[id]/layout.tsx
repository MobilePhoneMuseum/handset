import type {Metadata} from "next";

// The page is a client component, so its title lives here. It shows until the page sets the record's name.
export const metadata: Metadata = {
    title: "Asset",
};

export default function Layout({children}: LayoutProps<"/asset/[id]">) {
    return children;
}
