import {JetBrains_Mono, Montserrat} from "next/font/google";

// One JetBrains Mono for code and headings alike; globals.css points --font-heading at it.
const mono = JetBrains_Mono({subsets: ['latin'], variable: '--font-mono'});

const montserrat = Montserrat({subsets: ['latin'], variable: '--font-sans'});

export {mono, montserrat}
