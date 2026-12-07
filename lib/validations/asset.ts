import {z} from 'zod';
import type {Create_Asset_Input} from '@/types/gql/schema';
import {ASSET_LIFECYCLES} from '@/lib/asset-lifecycle';

export const assetImageFormSchema = z.looseObject({
    id: z.string(),
});

export const assetProductFormSchema = z.looseObject({
    id: z.string(),
});

export const assetLocationFormSchema = z.looseObject({
    id: z.string(),
});

export const assetSerialSchema = z.string()
    .trim()
    .min(1, 'Serial Number is required')
    .max(64, 'Serial must be 64 characters or less');

export const assetFormSchema = z.object({
    name: z.string().trim().min(1, 'Name is required').max(255, 'Name must be 255 characters or less'),
    type: z.string().trim().max(255, 'Type must be 255 characters or less'),
    serial: z.string().trim().max(64, 'Serial must be 64 characters or less'),
    lifecycle: z.enum(ASSET_LIFECYCLES),
    is_museum_article: z.boolean(),
    description: z.string().max(1000, 'Description must be 1000 characters or less'),
    product: assetProductFormSchema.nullable(),
    location: assetLocationFormSchema.nullable().optional(),
    reference_photo: assetImageFormSchema.nullable(),
});

export type AssetFormValues = z.infer<typeof assetFormSchema>;

/** Builds the Directus create input, leaving out blank optional fields. */
export function buildAssetCreateInput(values: AssetFormValues): Create_Asset_Input {
    const photo = values.reference_photo;
    return {
        name: values.name.trim(),
        type: values.type.trim() || undefined,
        serial: values.serial.trim() || undefined,
        lifecycle: values.lifecycle,
        is_museum_article: values.is_museum_article,
        description: values.description.trim() || undefined,
        product: values.product ? {id: values.product.id} : undefined,
        // Passing the slug as well, as the product form does, in case the GraphQL create input insists on it.
        location: values.location
            ? {
                id: values.location.id,
                slug: typeof values.location.slug === 'string' ? values.location.slug : undefined
            }
            : undefined,
        // The GraphQL create input insists on these file fields, even when linking an uploaded file.
        reference_photo: photo ? {
            id: photo.id,
            storage: String(photo.storage ?? ''),
            filename_download: String(photo.filename_download ?? ''),
        } : undefined,
    };
}
