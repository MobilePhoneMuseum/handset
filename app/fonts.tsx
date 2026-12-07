import {JetBrains_Mono, Montserrat} from "next/font/google";
import localFont from "next/font/local";

// One JetBrains Mono for code and headings alike; globals.css points --font-heading at it.
const mono = JetBrains_Mono({subsets: ['latin'], variable: '--font-mono'});

const montserrat = Montserrat({subsets: ['latin'], variable: '--font-sans'});

// Loaded everywhere: the site header's brand uses it on every page, as well as the home page's heading and counts.
const nokiaFC22 = localFont({
    src: '../public/fonts/NokiaFC22.woff2',
    weight: '400',
    style: 'normal',
    variable: '--font-nokia-fc22',
});

export {mono, montserrat, nokiaFC22}
