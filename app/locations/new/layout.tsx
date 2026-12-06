import type {Metadata} from "next";

// The page is a client component, so its title lives here.
export const metadata: Metadata = {
    title: "New Location",
};

export default function Layout({children}: LayoutProps<"/locations/new">) {
    return children;
}
