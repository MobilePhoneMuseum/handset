export function selectDirectusApiUrl(
    isServer: boolean,
    internalUrl: string | undefined,
    publicUrl: string | undefined
): string {
    return isServer && internalUrl ? internalUrl : publicUrl ?? "";
}

export function getDirectusApiUrl(path = ""): string {
    const isServer = typeof window === "undefined";
    const internalUrl = isServer ? process.env.DIRECTUS_INTERNAL_API : undefined;
    const baseUrl = selectDirectusApiUrl(
        isServer,
        internalUrl,
        process.env.NEXT_PUBLIC_DIRECTUS_API
    );

    return `${baseUrl}${path}`;
}