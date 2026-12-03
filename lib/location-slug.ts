import env from '@/lib/env';

export const shortUrlHost = new URL(env.appShortUrl).host;

export const location_slug = `${shortUrlHost}/loc/`;

export const product_slug = `${shortUrlHost}/pr/`;

export const asset_slug = `${shortUrlHost}/a/`;
