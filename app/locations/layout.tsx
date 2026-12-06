import type {Metadata} from "next";

// The page is a client component, so its title lives here.
export const metadata: Metadata = {
    title: "Locations",
};

export default function Layout({children}: LayoutProps<"/locations">) {
    return children;
}
