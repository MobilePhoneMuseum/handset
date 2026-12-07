'use client';

import * as React from 'react';
import {useApolloClient, useMutation, useQuery} from '@apollo/client/react';
import {useForm} from 'react-hook-form';
import {zodResolver} from '@hookform/resolvers/zod';
import {HugeiconsIcon} from '@hugeicons/react';
import {CheckmarkCircle02Icon, FlipPhoneIcon, Loading03Icon} from '@hugeicons/core-free-icons';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {Badge} from '@/components/ui/badge';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue,} from '@/components/ui/select';
import {
    Field,
    FieldDescription,
    FieldError,
    FieldGroup,
    FieldLabel,
    FieldLegend,
    FieldSet
} from '@/components/ui/field';
import {toast} from '@/components/ui/toast';
import {EntityCombobox} from '@/components/entity-combobox';
import {CREATE_MODEL, SEARCH_BRANDS, SEARCH_FORM_FACTORS, SEARCH_MODELS,} from '@/app/products/new/queries';
import {modelFormSchema, type ModelFormValues, slugify,} from '@/lib/validations/product';
import {invalidateModelCache} from '@/lib/apollo/model-cache';
import {Model} from "@/types/gql/schema";

export type ModelItem = Model;

interface ModelSelectOrCreateProps {
    selectedModel: Model | null;
    onChange: (model: Model | null) => void;
    disabled?: boolean;
    error?: string;
}

function useModelSearch(term: string, isOpen: boolean) {
    const {data, loading} = useQuery<{ model: Model[] }>(SEARCH_MODELS, {
        variables: {
            search: term.trim() || undefined,
            limit: 20,
            filter: {status: {_neq: 'deleted'}},
        },
        skip: !isOpen && !term,
    });
    return {items: loading ? [] : data?.model ?? [], loading};
}

const modelTitle = (model: Model) => `${model.brand_id?.name ? `${model.brand_id.name} ` : ''}${model.name || model.display_name || ''}`;

export function ModelSelectOrCreate({selectedModel, onChange, disabled = false, error}: ModelSelectOrCreateProps) {
    const [isCreateOpen, setIsCreateOpen] = React.useState(false);
    const [defaultName, setDefaultName] = React.useState('');

    return (
        <>
            <EntityCombobox
                selected={selectedModel}
                onChange={onChange}
                useSearch={useModelSearch}
                getId={(model) => model.id}
                getLabel={modelTitle}
                renderSelected={(model) => (
                    <>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="min-w-0 wrap-anywhere font-medium text-foreground">
                                <b>{model.brand_id?.name ? `${model.brand_id.name} ` : ''}</b>
                                {model.name || model.display_name}
                            </span>
                            {model.codename && (
                                <Badge variant="secondary" className="font-mono">{model.codename}</Badge>
                            )}
                            {model.form_factor_id?.name && (
                                <Badge variant="outline">{model.form_factor_id.name}</Badge>
                            )}
                        </div>
                        <p className="text-xs text-muted-foreground font-mono">{model.release_year}</p>
                    </>
                )}
                renderItem={(model) => (
                    <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                        <span className="flex min-w-0 flex-wrap items-center gap-x-2">
                            <HugeiconsIcon icon={FlipPhoneIcon} className="shrink-0 text-muted-foreground"/>
                            <span className="min-w-0 font-medium">{modelTitle(model)}</span>
                            {model.codename && (
                                <span className="font-mono text-xs text-muted-foreground">({model.codename})</span>
                            )}
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5">
                            {model.form_factor_id?.name && (
                                <span className="text-xs text-muted-foreground">{model.form_factor_id.name}</span>
                            )}
                            {model.release_year && <Badge variant="outline">{model.release_year}</Badge>}
                        </span>
                    </div>
                )}
                placeholder="Search existing models..."
                searchLabel="Search models"
                noun="models"
                create={{
                    label: 'New Model',
                    onCreate: (term) => {
                        setDefaultName(term);
                        setIsCreateOpen(true);
                    },
                }}
                disabled={disabled}
                error={error}
            />
            <CreateModelDialog
                open={isCreateOpen}
                onOpenChange={setIsCreateOpen}
                defaultName={defaultName}
                onCreated={(model) => {
                    onChange(model);
                    setIsCreateOpen(false);
                }}
            />
        </>
    );
}

type BrandItem = { id: string; name: string };

function useBrandSearch(term: string, isOpen: boolean) {
    const {data, loading} = useQuery<{ brand: BrandItem[] }>(SEARCH_BRANDS, {
        variables: {search: term.trim() || undefined, limit: 50},
        skip: !isOpen && !term,
    });
    return {items: loading ? [] : data?.brand ?? [], loading};
}

function BrandSelect({selectedBrand, onChange, disabled, error}: {
    selectedBrand: BrandItem | null;
    onChange: (brand: BrandItem | null) => void;
    disabled?: boolean;
    error?: string;
}) {
    return (
        <EntityCombobox
            selected={selectedBrand}
            onChange={onChange}
            useSearch={useBrandSearch}
            getId={(brand) => brand.id}
            getLabel={(brand) => brand.name}
            renderSelected={(brand) => <span className="wrap-anywhere font-medium text-foreground">{brand.name}</span>}
            renderItem={(brand) => <span className="font-medium">{brand.name}</span>}
            placeholder="Search brands (e.g. Nokia, Apple, Motorola)..."
            searchLabel="Search brands"
            noun="brands"
            disabled={disabled}
            error={error}
        />
    );
}

interface CreateModelDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    defaultName?: string;
    onCreated: (model: Model) => void;
}

export function CreateModelDialog({
                                      open,
                                      onOpenChange,
                                      defaultName = '',
                                      onCreated,
                                  }: CreateModelDialogProps) {
    const apolloClient = useApolloClient();
    const [selectedBrand, setSelectedBrand] = React.useState<BrandItem | null>(null);

    const days: { label: string; value: string | null }[] = [
        {label: "DD", value: null},
    ]
    for (let i = 0; i < 31; i++) {
        days.push({label: (i + 1).toString().padStart(2, '0'), value: (i + 1).toString().padStart(2, '0')});
    }
    const months: { label: string; value: string | null }[] = [
        {label: "MM", value: null},
    ]
    for (let i = 0; i < 12; i++) {
        months.push({label: (i + 1).toString().padStart(2, '0'), value: (i + 1).toString().padStart(2, '0')});
    }

    const {data: formFactorData, loading: formFactorsLoading} = useQuery<{
        form_factor: { id: string; name: string }[];
    }>(SEARCH_FORM_FACTORS, {
        variables: {limit: 100},
        skip: !open,
    });

    const [createModel, {loading: isSubmitting}] = useMutation<{ create_model_item: Model }>(CREATE_MODEL);

    const form = useForm<ModelFormValues>({
        resolver: zodResolver(modelFormSchema),
        defaultValues: {
            brand_id: '',
            name: defaultName,
            slug: slugify(defaultName),
            codename: '',
            form_factor_id: '14',
            release_year: '',
            release_month: '',
            release_day: '',
            weight: null,
            description: '',
            status: 'published',
        },
    });

    React.useEffect(() => {
        if (!open) {
            setSelectedBrand(null);
        } else if (defaultName) {
            form.setValue('name', defaultName);
            form.setValue('slug', slugify(defaultName));
        }
    }, [open, defaultName, form]);

    const handleBrandChange = (brand: BrandItem | null) => {
        setSelectedBrand(brand);
        form.setValue('brand_id', brand?.id ?? '', {shouldValidate: true});
    };

    const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const nameVal = e.target.value;
        form.setValue('name', nameVal, {shouldValidate: true});
        form.setValue('slug', slugify(nameVal), {shouldValidate: true});
    };

    const onSubmit = async (values: ModelFormValues) => {
        try {
            const res = await createModel({
                variables: {
                    data: {
                        name: values.name.trim(),
                        slug: values.slug.trim(),
                        brand_id: {id: values.brand_id},
                        form_factor_id: values.form_factor_id ? {id: values.form_factor_id} : undefined,
                        codename: values.codename?.trim() || undefined,
                        release_year: values.release_year?.trim() || undefined,
                        release_month: values.release_month?.trim() || undefined,
                        release_day: values.release_day?.trim() || undefined,
                        weight: values.weight || undefined,
                        description: values.description?.trim() || undefined,
                        status: values.status,
                    },
                },
            });

            const created = res?.data?.create_model_item;
            if (created) {
                void invalidateModelCache(apolloClient);
                toast.add({
                    type: 'success',
                    description: `Model "${created.name}" created successfully`,
                });
                form.reset();
                setSelectedBrand(null);
                onCreated(created);
            }
        } catch (err: unknown) {
            const errorMessage = err instanceof Error ? err.message : 'Failed to create model';
            toast.add({
                type: 'error',
                description: errorMessage,
            });
        }
    };

    const formFactors: { id: string; name: string }[] = React.useMemo(
        () => formFactorData?.form_factor || [],
        [formFactorData]
    );

    const formFactorItems = React.useMemo(() => {
        return formFactors.map((f) => ({value: f.id, label: f.name}));
    }, [formFactors]);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <HugeiconsIcon icon={FlipPhoneIcon} className="size-5 text-primary"/>
                        Create New Model
                    </DialogTitle>
                    <DialogDescription>
                        Register a new handset model to link with inventory items.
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
                        <Field>
                            <FieldLabel>
                                Brand <span className="text-destructive">*</span>
                            </FieldLabel>
                            <BrandSelect
                                selectedBrand={selectedBrand}
                                onChange={handleBrandChange}
                                disabled={isSubmitting}
                                error={form.formState.errors.brand_id?.message}
                            />
                        </Field>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <Field>
                                <FieldLabel>
                                    Model Name <span className="text-destructive">*</span>
                                </FieldLabel>
                                <Input
                                    placeholder="e.g. Fairphone 4"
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
                                    placeholder="[generated by name]"
                                    {...form.register('slug')}
                                    disabled={isSubmitting}
                                    aria-invalid={!!form.formState.errors.slug}
                                />
                                {form.formState.errors.slug && (
                                    <FieldError>{form.formState.errors.slug.message}</FieldError>
                                )}
                            </Field>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <Field>
                                <FieldLabel>Codename</FieldLabel>
                                <Input
                                    placeholder="e.g. Grouper, Neo"
                                    {...form.register('codename')}
                                    disabled={isSubmitting}
                                />
                            </Field>

                            <Field>
                                <FieldLabel>Form Factor <span className="text-destructive">*</span></FieldLabel>
                                <Select
                                    items={formFactorItems}
                                    value={form.watch('form_factor_id')}
                                    onValueChange={(val) => {
                                        if (val) {
                                            form.setValue('form_factor_id', val, {shouldValidate: true});
                                        } else {
                                            form.setValue('form_factor_id', '', {shouldValidate: true});
                                        }
                                    }}
                                    disabled={formFactorsLoading || isSubmitting}
                                >
                                    <SelectTrigger>
                                        <SelectValue
                                            placeholder={formFactorsLoading ? 'Loading form factors...' : 'Select Form Factor'}>
                                            {(val) => formFactors.find((f) => f.id === val)?.name || (formFactorsLoading ? 'Loading form factors...' : val)}
                                        </SelectValue>
                                    </SelectTrigger>
                                    <SelectContent>
                                        {formFactors.map((f) => (
                                            <SelectItem key={f.id} value={f.id}>
                                                {f.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </Field>
                        </div>
                        <FieldGroup>
                            <FieldSet>
                                <FieldLegend>Announcement Date</FieldLegend>
                                <FieldDescription>
                                    Where possible, use the date of the announcement, not first orders / release.
                                    Coarseness is permitted (e.g. just year).
                                </FieldDescription>
                                <FieldGroup>
                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                                        <Field>
                                            <FieldLabel>Day</FieldLabel>
                                            <Select items={days}
                                                    disabled={isSubmitting} {...form.register('release_day')}>
                                                <SelectTrigger id="checkout-7j9-exp-year-f59">
                                                    <SelectValue/>
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectGroup>
                                                        {days.map((item) => (
                                                            <SelectItem key={item.value} value={item.value}>
                                                                {item.label}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectGroup>
                                                </SelectContent>
                                            </Select>
                                        </Field>
                                        <Field>
                                            <FieldLabel>Month</FieldLabel>
                                            <Select items={months}
                                                    disabled={isSubmitting} {...form.register('release_month')}>
                                                <SelectTrigger id="checkout-7j9-exp-year-f59">
                                                    <SelectValue/>
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectGroup>
                                                        {months.map((item) => (
                                                            <SelectItem key={item.value} value={item.value}>
                                                                {item.label}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectGroup>
                                                </SelectContent>
                                            </Select>
                                        </Field>
                                        <Field>
                                            <FieldLabel>Year</FieldLabel>
                                            <Input
                                                placeholder="e.g. 2001"
                                                {...form.register('release_year')}
                                                disabled={isSubmitting}
                                            />
                                        </Field>
                                    </div>
                                </FieldGroup>
                            </FieldSet>
                        </FieldGroup>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <Field>
                                <FieldLabel>
                                    Weight <span className="text-muted">(grams)</span>
                                </FieldLabel>
                                <Input
                                    type="number"
                                    placeholder="e.g. 50"
                                    {...form.register('weight', {
                                        setValueAs: (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
                                    })}
                                    disabled={isSubmitting}
                                    aria-invalid={!!form.formState.errors.weight}
                                />
                                {form.formState.errors.weight && (
                                    <FieldError>{form.formState.errors.weight.message}</FieldError>
                                )}
                            </Field>
                        </div>


                        <Field>
                            <FieldLabel>Description / Summary</FieldLabel>
                            <Textarea
                                placeholder="An optional brief description of the model - published on the website"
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
                                    Create Model
                                </>
                            )}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
