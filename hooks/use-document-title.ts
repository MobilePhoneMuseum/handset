'use client';

import React from 'react';
import env from '@/lib/env';

/**
 * Replaces the route's static title (from its layout's metadata) once a client page knows what it shows, e.g. the
 * product's name. Follows the title template in app/layout.tsx, so SiteHeader strips the suffix as usual.
 */
export function useDocumentTitle(title: string | undefined) {
    React.useEffect(() => {
        if (title) document.title = `${title} · ${env.siteName || 'Handset'}`;
    }, [title]);
}
