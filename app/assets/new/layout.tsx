import type {Metadata} from "next";

// The page is a client component, so its title lives here.
export const metadata: Metadata = {
    title: "New Asset",
};

export default function Layout({children}: LayoutProps<"/assets/new">) {
    return children;
}
