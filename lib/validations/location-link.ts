export function parseLocationLink(value: string, locationSlug: string): string {
    const input = value.trim();
    if (!input) {
        throw new Error(`Enter a numeric Location ID, or a location link such as ${locationSlug}[ID].`);
    }
    if (/\s/.test(input) || /[?#]/.test(input)) {
        throw new Error('Use a location link with no spaces, query string, or fragment.');
    }

    const hasPathSeparator = /[\/\\]/.test(input);
    const hasScheme = /^[a-z][a-z\d+.-]*:/i.test(input);
    if (!hasPathSeparator && !hasScheme) {
        if (input === '.' || input === '..' || /[\u0000-\u001f\u007f]/u.test(input)) {
            throw new Error('The location ID is invalid.');
        }
        return input;
    }

    const candidate = /^https?:\/\//i.test(input) ? input : `https://${input}`;
    let url: URL;
    let configuredLocation: URL;
    try {
        url = new URL(candidate);
        configuredLocation = new URL(
            /^https?:\/\//i.test(locationSlug) ? locationSlug : `https://${locationSlug}`,
        );
    } catch {
        throw new Error('Enter a valid location link.');
    }

    if (
        (url.protocol !== 'http:' && url.protocol !== 'https:') ||
        url.username ||
        url.password ||
        url.host.toLowerCase() !== configuredLocation.host.toLowerCase() ||
        configuredLocation.username ||
        configuredLocation.password ||
        !configuredLocation.pathname.endsWith('/') ||
        configuredLocation.search ||
        configuredLocation.hash
    ) {
        throw new Error(`Use a location link starting with ${locationSlug}[ID].`);
    }

    const rawPath = candidate.match(/^https?:\/\/[^/\\]+(\/[^?#]*)$/i)?.[1];
    if (!rawPath?.startsWith(configuredLocation.pathname)) {
        throw new Error(`Use a location link in the format ${locationSlug}[ID].`);
    }
    const rawId = rawPath.slice(configuredLocation.pathname.length);
    if (!rawId || /[\/\\]/.test(rawId)) {
        throw new Error(`Use a location link in the format ${locationSlug}[ID].`);
    }

    let id: string;
    try {
        id = decodeURIComponent(rawId);
    } catch {
        throw new Error('The location ID contains invalid percent-encoding.');
    }

    if (
        !id.trim() ||
        id === '.' ||
        id === '..' ||
        /[\/\\\u0000-\u001f\u007f]/u.test(id)
    ) {
        throw new Error('The location ID is invalid.');
    }

    return id;
}