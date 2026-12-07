import localFont from "next/font/local";

// Only the home page uses these, so they are imported there and load on no other page. Label printing embeds Galano
// Grotesque separately, from the .otf files (see lib/printer/label-fonts).

// Only the bold face: the home tagline it sets is semibold, which renders with it.
const galanoGrotesque = localFont({
    src: '../public/fonts/GalanoGrotesqueBold.woff2',
    weight: '700',
    style: 'normal',
    variable: '--font-galano-grotesque',
});

const nokiaFC22 = localFont({
    src: '../public/fonts/NokiaFC22.woff2',
    weight: '400',
    style: 'normal',
    variable: '--font-nokia-fc22',
});

export {galanoGrotesque, nokiaFC22}
