const labelFonts = [
    {family: 'Galano Grotesque', weight: 400, path: '/fonts/GalanoGrotesqueRegular.otf'},
    {family: 'Galano Grotesque', weight: 700, path: '/fonts/GalanoGrotesqueBold.otf'},
] as const;

const fontDataUrlPromises = new Map<string, Promise<string>>();

function toBase64(bytes: Uint8Array): string {
    let binary = '';
    const chunkSize = 0x8000;
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
    }
    return btoa(binary);
}

function loadFontDataUrl(path: string): Promise<string> {
    const cachedPromise = fontDataUrlPromises.get(path);
    if (cachedPromise) return cachedPromise;

    const fontPromise = fetch(path).then(async (response) => {
        if (!response.ok) {
            throw new Error(`Font request failed with status ${response.status}.`);
        }
        const bytes = new Uint8Array(await response.arrayBuffer());
        return `data:font/otf;base64,${toBase64(bytes)}`;
    }).catch((error: unknown) => {
        fontDataUrlPromises.delete(path);
        throw new Error(`Failed to load label font "${path}".`, {cause: error});
    });

    fontDataUrlPromises.set(path, fontPromise);
    return fontPromise;
}

export async function createLabelFontFaceStyles(): Promise<string> {
    const dataUrls = await Promise.all(labelFonts.map(({path}) => loadFontDataUrl(path)));
    return labelFonts.map(({
                               family,
                               weight
                           }, index) => `@font-face{font-family:'${family}';font-style:normal;font-weight:${weight};src:url('${dataUrls[index]}') format('opentype');}`).join('\n');
}