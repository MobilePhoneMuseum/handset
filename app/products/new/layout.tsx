import type {Metadata} from "next";

// The page is a client component, so its title lives here.
export const metadata: Metadata = {
    title: "New Product",
};

export default function Layout({children}: LayoutProps<"/products/new">) {
    return children;
}
