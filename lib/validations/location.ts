import {z} from 'zod';
import type {Create_Archive_Location_Input} from '@/types/gql/graphql';

export const locationFormSchema = z.object({
    name: z.string().trim().min(1, 'Location name is required'),
    slug: z.string().trim().optional(),
    type: z.enum(['site', 'zone', 'container'], {error: 'Select a location type'}),
    description: z.string().trim().optional(),
    status: z.enum(['draft', 'published']),
});

export type LocationFormValues = z.infer<typeof locationFormSchema>;

export function buildLocationCreateInput(values: LocationFormValues): Create_Archive_Location_Input {
    const name = values.name.trim();
    if (!name) throw new Error('Location name is required.');

    const slug = values.slug?.trim();
    const description = values.description?.trim();

    return {
        name,
        status: values.status,
        type: values.type,
        ...(slug ? {slug} : {}),
        ...(description ? {description} : {}),
    };
}