'use client';

import * as React from 'react';
import {useApolloClient, useMutation, useQuery} from '@apollo/client/react';
import {useForm} from 'react-hook-form';
import {zodResolver} from '@hookform/resolvers/zod';
import {HugeiconsIcon} from '@hugeicons/react';
import {CheckmarkCircle02Icon, Loading03Icon, UserIcon} from '@hugeicons/core-free-icons';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {Field, FieldError, FieldGroup, FieldLabel} from '@/components/ui/field';
import {toast} from '@/components/ui/toast';
import {EntityCombobox} from '@/components/entity-combobox';
import {CREATE_DONOR, SEARCH_DONORS,} from '@/app/products/new/queries';
import {donorFormSchema, type DonorFormValues, slugify,} from '@/lib/validations/product';
import {invalidateDonorCache} from '@/lib/apollo/donor-cache';
import {Donor} from "@/types/gql/schema";

export type DonorItem = Donor;

interface DonorSelectOrCreateProps {
    selectedDonor: Donor | null;
    onChange: (donor: Donor | null) => void;
    disabled?: boolean;
    error?: string;
}

function useDonorSearch(term: string, isOpen: boolean) {
    const {data, loading} = useQuery<{ donor: Donor[] }>(SEARCH_DONORS, {
        variables: {
            search: term.trim() || undefined,
            limit: 20,
            filter: {status: {_neq: 'deleted'}},
        },
        skip: !isOpen && !term,
    });
    return {items: loading ? [] : data?.donor ?? [], loading};
}

export function DonorSelectOrCreate({selectedDonor, onChange, disabled = false, error}: DonorSelectOrCreateProps) {
    const [isCreateOpen, setIsCreateOpen] = React.useState(false);
    const [defaultName, setDefaultName] = React.useState('');

    return (
        <>
            <EntityCombobox
                selected={selectedDonor}
                onChange={onChange}
                useSearch={useDonorSearch}
                getId={(donor) => donor.id}
                getLabel={(donor) => donor.name ?? ''}
                renderSelected={(donor) => (
                    <div className="flex min-w-0 items-center gap-3">
                        <div
                            className="flex size-9 shrink-0 items-center justify-center rounded bg-primary/10 text-primary">
                            <HugeiconsIcon icon={UserIcon} className="size-5"/>
                        </div>
                        <div className="min-w-0">
                            <span className="min-w-0 wrap-anywhere font-medium text-foreground">{donor.name}</span>
                            {donor.linkedin_url && (
                                <p className="wrap-anywhere text-xs text-muted-foreground font-mono">
                                    {donor.linkedin_url}
                                </p>
                            )}
                        </div>
                    </div>
                )}
                renderItem={(donor) => (
                    <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-2">
                            <HugeiconsIcon icon={UserIcon} className="shrink-0 text-muted-foreground"/>
                            <span className="min-w-0 font-medium">{donor.name}</span>
                        </span>
                        {donor.linkedin_url && (
                            <span className="min-w-0 truncate font-mono text-xs text-muted-foreground max-sm:hidden">
                                {donor.linkedin_url}
                            </span>
                        )}
                    </div>
                )}
                placeholder="Search existing donors or organizations..."
                searchLabel="Search donors"
                noun="donors"
                create={{
                    label: 'New Donor',
                    onCreate: (term) => {
                        setDefaultName(term);
                        setIsCreateOpen(true);
                    },
                }}
                disabled={disabled}
                error={error}
            />
            <CreateDonorDialog
                open={isCreateOpen}
                onOpenChange={setIsCreateOpen}
                defaultName={defaultName}
                onCreated={(donor) => {
                    onChange(donor);
                    setIsCreateOpen(false);
                }}
            />
        </>
    );
}

interface CreateDonorDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    defaultName?: string;
    onCreated: (donor: Donor) => void;
}

export function CreateDonorDialog({
                                      open,
                                      onOpenChange,
                                      defaultName = '',
                                      onCreated,
                                  }: CreateDonorDialogProps) {
    const apolloClient = useApolloClient();
    const [createDonor, {loading: isSubmitting}] = useMutation<{ create_donor_item: Donor }>(CREATE_DONOR);

    const form = useForm<DonorFormValues>({
        resolver: zodResolver(donorFormSchema),
        defaultValues: {
            name: defaultName,
            slug: slugify(defaultName),
            linkedin_url: '',
            description: '',
            status: 'published',
        },
    });

    React.useEffect(() => {
        if (open && defaultName) {
            form.setValue('name', defaultName);
            form.setValue('slug', slugify(defaultName));
        }
    }, [open, defaultName, form]);

    const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const nameVal = e.target.value;
        form.setValue('name', nameVal, {shouldValidate: true});
        form.setValue('slug', slugify(nameVal), {shouldValidate: true});
    };

    const onSubmit = async (values: DonorFormValues) => {
        try {
            const res = await createDonor({
                variables: {
                    data: {
                        name: values.name.trim(),
                        slug: values.slug.trim(),
                        linkedin_url: values.linkedin_url?.trim() || undefined,
                        description: values.description?.trim() || undefined,
                        status: values.status,
                    },
                },
            });

            const created = res?.data?.create_donor_item;
            if (created) {
                void invalidateDonorCache(apolloClient);
                toast.add({
                    type: 'success',
                    description: `Donor "${created.name}" created successfully`,
                });
                form.reset();
                onCreated(created);
            }
        } catch (err: unknown) {
            const errorMessage = err instanceof Error ? err.message : 'Failed to create donor';
            toast.add({
                type: 'error',
                description: errorMessage,
            });
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <HugeiconsIcon icon={UserIcon} className="size-5 text-primary"/>
                        Create New Donor
                    </DialogTitle>
                    <DialogDescription>
                        Register an individual or organization in the museum Hall of Fame.
                    </DialogDescription>
                </DialogHeader>

                <form
                    onSubmit={(e) => {
                        e.stopPropagation();
                        void form.handleSubmit(onSubmit)(e);
                    }}
                    className="space-y-4"
                >
                    <FieldGroup className="gap-4">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <Field>
                                <FieldLabel>
                                    Donor Name <span className="text-destructive">*</span>
                                </FieldLabel>
                                <Input
                                    placeholder="e.g. Ben Wood, Jane Doe"
                                    value={form.watch('name')}
                                    onChange={handleNameChange}
                                    disabled={isSubmitting}
                                    aria-invalid={!!form.formState.errors.name}
                                />
                                {form.formState.errors.name && (
                                    <FieldError>{form.formState.errors.name.message}</FieldError>
                                )}
                            </Field>

                            <Field>
                                <FieldLabel>
                                    Slug <span className="text-destructive">*</span>
                                </FieldLabel>
                                <Input
                                    placeholder="e.g. ben-wood"
                                    {...form.register('slug')}
                                    disabled={isSubmitting}
                                    aria-invalid={!!form.formState.errors.slug}
                                />
                                {form.formState.errors.slug && (
                                    <FieldError>{form.formState.errors.slug.message}</FieldError>
                                )}
                            </Field>
                        </div>

                        <Field>
                            <FieldLabel>LinkedIn URL</FieldLabel>
                            <Input
                                placeholder="https://www.linkedin.com/in/..."
                                {...form.register('linkedin_url')}
                                disabled={isSubmitting}
                                aria-invalid={!!form.formState.errors.linkedin_url}
                            />
                            {form.formState.errors.linkedin_url && (
                                <FieldError>{form.formState.errors.linkedin_url.message}</FieldError>
                            )}
                        </Field>

                        <Field>
                            <FieldLabel>Bio / Relationship Notes</FieldLabel>
                            <Textarea
                                placeholder="Details about the donor or donation context..."
                                rows={3}
                                {...form.register('description')}
                                disabled={isSubmitting}
                            />
                        </Field>
                    </FieldGroup>

                    <DialogFooter className="pt-2">
                        <DialogClose render={<Button type="button" variant="outline" disabled={isSubmitting}/>}>
                            Cancel
                        </DialogClose>
                        <Button type="submit" disabled={isSubmitting} className="gap-2">
                            {isSubmitting ? (
                                <>
                                    <HugeiconsIcon icon={Loading03Icon} className="size-4 animate-spin"/>
                                    Creating...
                                </>
                            ) : (
                                <>
                                    <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-4"/>
                                    Create Donor
                                </>
                            )}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
