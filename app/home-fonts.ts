import localFont from "next/font/local";

// Only the home page uses this, so it is imported there and loads on no other page. Label printing embeds Galano
// Grotesque separately, from the .otf files (see lib/printer/label-fonts).

// Only the bold face: the home tagline it sets is semibold, which renders with it.
const galanoGrotesque = localFont({
    src: '../public/fonts/GalanoGrotesqueBold.woff2',
    weight: '700',
    style: 'normal',
    variable: '--font-galano-grotesque',
});

export {galanoGrotesque}
