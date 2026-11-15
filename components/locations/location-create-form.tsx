'use client';

import * as React from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useApolloClient, useMutation} from '@apollo/client/react';
import {useForm, useWatch} from 'react-hook-form';
import {zodResolver} from '@hookform/resolvers/zod';
import {HugeiconsIcon} from '@hugeicons/react';
import {
    CheckmarkCircle02Icon,
    InformationCircleIcon,
    LandPlotIcon,
    Loading03Icon,
    PrinterIcon
} from '@hugeicons/core-free-icons';

import {Alert, AlertDescription, AlertTitle} from '@/components/ui/alert';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle} from '@/components/ui/card';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle
} from '@/components/ui/dialog';
import {Field, FieldError, FieldGroup, FieldLabel} from '@/components/ui/field';
import {Input} from '@/components/ui/input';
import {ButtonGroup, ButtonGroupText} from '@/components/ui/button-group';
import {Label} from '@/components/ui/label';
import {Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select';
import {Textarea} from '@/components/ui/textarea';
import {CREATE_LOCATION} from '@/app/locations/new/queries';
import {ChangeLocationParentDialog} from '@/components/locations/change-location-parent-dialog';
import {toast} from '@/components/ui/toast';
import {usePrinter} from '@/hooks/use-printer';
import {getLabelAutoprint, useLabelAutoprintEnabled} from '@/hooks/use-local-configuration';
import {locationLabelTemplate} from '@/lib/printer/label-templates';
import {LOCATION_TYPE_OPTIONS} from '@/lib/location-type';
import {buildLocationCreateInput, locationFormSchema, type LocationFormValues} from '@/lib/validations/location';

type CreatedLocation = {
    id: string;
    name: string;
    slug?: string | null;
    type?: string | null;
};

export function LocationCreateForm() {
    const router = useRouter();
    const {isConnected, isPrinting, printLabel} = usePrinter();
    const isLabelAutoprintEnabled = useLabelAutoprintEnabled();
    const apolloClient = useApolloClient();
    const [createLocation, {loading: isCreating}] = useMutation<{
        create_archive_location_item: CreatedLocation | null;
    }>(CREATE_LOCATION);
    const [submitError, setSubmitError] = React.useState<string | null>(null);
    const [createdLocation, setCreatedLocation] = React.useState<CreatedLocation | null>(null);
    const [isSuccessDialogOpen, setIsSuccessDialogOpen] = React.useState(false);
    const [isParentDialogOpen, setIsParentDialogOpen] = React.useState(false);

    const form = useForm<LocationFormValues>({
        resolver: zodResolver(locationFormSchema),
        defaultValues: {
            name: '',
            slug: '',
            type: undefined,
            description: '',
            status: 'published',
        },
    });
    const isSubmitting = isCreating || form.formState.isSubmitting;
    const status = useWatch({control: form.control, name: 'status'});
    const type = useWatch({control: form.control, name: 'type'});

    const onSubmit = async (values: LocationFormValues) => {
        setSubmitError(null);

        try {
            const result = await createLocation({
                variables: {data: buildLocationCreateInput(values)},
            });
            const createdLocation = result.data?.create_archive_location_item;
            if (!createdLocation?.id || !createdLocation.name) {
                throw new Error('The location was created without returning its ID and name.');
            }

            apolloClient.cache.evict({id: 'ROOT_QUERY', fieldName: 'archive_location'});
            apolloClient.cache.evict({id: 'ROOT_QUERY', fieldName: 'archive_location_aggregated'});
            apolloClient.cache.gc();
            form.reset();
            const createdLocationForDialog = {
                id: createdLocation.id,
                name: createdLocation.name,
                slug: createdLocation.slug,
                type: createdLocation.type,
            };
            setCreatedLocation(createdLocationForDialog);
            setIsSuccessDialogOpen(true);
            if (getLabelAutoprint()) {
                void handlePrintCreatedLabel(1, createdLocationForDialog);
            }
        } catch (error) {
            setSubmitError(error instanceof Error ? error.message : 'Unable to create location. Please try again.');
        }
    };

    const handlePrintCreatedLabel = async (copies: number, locationToPrint = createdLocation) => {
        if (!locationToPrint) return;
        if (!isConnected) {
            toast.add({
                type: 'error',
                description: 'Printer is not connected. Please connect your USB label printer through the sidebar.',
            });
            return;
        }
        if (isPrinting) {
            toast.add({
                type: 'error',
                description: 'Printer is busy. Please wait for the current print job to finish.'
            });
            return;
        }

        try {
            const ok = await printLabel(locationToPrint, locationLabelTemplate, {
                labelSize: 'small_47x20',
                copies,
            });
            if (ok) {
                toast.add({type: 'success', description: 'Labels printed.'});
            } else {
                toast.add({type: 'error', description: 'Label print failed.'});
            }
        } catch {
            toast.add({type: 'error', description: 'An error occurred while printing the label.'});
        }
    };

    const handleCreateAnother = () => {
        form.reset();
        setSubmitError(null);
        setCreatedLocation(null);
        setIsSuccessDialogOpen(false);
    };

    const errors = form.formState.errors;

    return (
        <div className="mx-auto w-full max-w-3xl">
            <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-6">
                {submitError && (
                    <Alert variant="destructive">
                        <AlertTitle>Unable to create location</AlertTitle>
                        <AlertDescription>{submitError}</AlertDescription>
                    </Alert>
                )}

                <Card className="rounded-none border-border shadow-xs">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-base font-semibold">
                            <HugeiconsIcon icon={LandPlotIcon} className="size-4 text-primary"/>
                            Location Details
                        </CardTitle>
                        <CardDescription>Add a new archive location.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <FieldGroup className="gap-4">
                            <Field data-invalid={!!errors.name}>
                                <FieldLabel htmlFor="location-name">Name <span
                                    className="text-destructive">*</span></FieldLabel>
                                <Input
                                    id="location-name"
                                    placeholder="e.g. Storage Room"
                                    {...form.register('name')}
                                    aria-invalid={!!errors.name}
                                    disabled={isSubmitting}
                                />
                                {errors.name && <FieldError>{errors.name.message}</FieldError>}
                            </Field>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <Field data-invalid={!!errors.slug}>
                                    <FieldLabel htmlFor="location-slug">Slug</FieldLabel>
                                    <Input
                                        id="location-slug"
                                        placeholder="Optional URL slug"
                                        {...form.register('slug')}
                                        aria-invalid={!!errors.slug}
                                        disabled={isSubmitting}
                                    />
                                    {errors.slug && <FieldError>{errors.slug.message}</FieldError>}
                                </Field>

                                <Field data-invalid={!!errors.type}>
                                    <FieldLabel htmlFor="location-type">Type <span className="text-destructive">*</span></FieldLabel>
                                    <Select
                                        value={type ?? null}
                                        items={LOCATION_TYPE_OPTIONS}
                                        onValueChange={(value) => {
                                            if (value === 'site' || value === 'zone' || value === 'container') {
                                                form.setValue('type', value, {shouldDirty: true, shouldValidate: true});
                                            }
                                        }}
                                        disabled={isSubmitting}
                                    >
                                        <SelectTrigger id="location-type" aria-invalid={!!errors.type}
                                                       aria-required="true">
                                            <SelectValue placeholder="Select Type"/>
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectGroup>
                                                {LOCATION_TYPE_OPTIONS.map(({value, label}) => (
                                                    <SelectItem key={value} value={value}>{label}</SelectItem>
                                                ))}
                                            </SelectGroup>
                                        </SelectContent>
                                    </Select>
                                    {errors.type && <FieldError>{errors.type.message}</FieldError>}
                                </Field>
                            </div>

                            <Field>
                                <FieldLabel htmlFor="location-status">Publication Status</FieldLabel>
                                <Select
                                    value={status}
                                    onValueChange={(value) => {
                                        if (value === 'draft' || value === 'published') {
                                            form.setValue('status', value, {shouldDirty: true, shouldValidate: true});
                                        }
                                    }}
                                    disabled={isSubmitting}
                                >
                                    <SelectTrigger id="location-status">
                                        <SelectValue placeholder="Select Status"/>
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="draft">Proposed</SelectItem>
                                        <SelectItem value="published">Active</SelectItem>
                                    </SelectContent>
                                </Select>
                            </Field>

                            <Field data-invalid={!!errors.description}>
                                <FieldLabel htmlFor="location-description">Description</FieldLabel>
                                <Textarea
                                    id="location-description"
                                    placeholder="Describe this location or its contents..."
                                    rows={4}
                                    {...form.register('description')}
                                    aria-invalid={!!errors.description}
                                    disabled={isSubmitting}
                                />
                                {errors.description && <FieldError>{errors.description.message}</FieldError>}
                            </Field>
                        </FieldGroup>
                    </CardContent>
                    <CardFooter className="justify-end gap-2 border-t">
                        <Link href="/locations">
                            <Button type="button" variant="outline" disabled={isSubmitting}>Cancel</Button>
                        </Link>
                        <Button type="submit" disabled={isSubmitting}>
                            <HugeiconsIcon
                                icon={isSubmitting ? Loading03Icon : CheckmarkCircle02Icon}
                                data-icon="inline-start"
                                className={isSubmitting ? 'animate-spin' : undefined}
                            />
                            {isSubmitting ? 'Creating...' : 'Create Location'}
                        </Button>
                    </CardFooter>
                    {isLabelAutoprintEnabled && (
                        <div className="px-6 pb-6">
                            <Alert>
                                <HugeiconsIcon icon={InformationCircleIcon} className="size-4"/>
                                <AlertTitle>Label Autoprint is on</AlertTitle>
                                <AlertDescription>
                                    Submitting this form will automatically attempt to print 1 location label.
                                </AlertDescription>
                            </Alert>
                        </div>
                    )}
                </Card>
            </form>

            <Dialog open={isSuccessDialogOpen} onOpenChange={setIsSuccessDialogOpen}>
                <DialogContent className="sm:max-w-xl">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-primary">
                            <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-5"/>
                            Location {createdLocation ? `#${createdLocation.id} Created` : 'Created'}
                        </DialogTitle>
                        <DialogDescription>Next Steps:</DialogDescription>
                    </DialogHeader>
                    <div className="flex flex-col gap-2">
                        <div className="flex flex-wrap items-center justify-center gap-2">
                            <ButtonGroup>
                                <ButtonGroupText render={<Label/>} className="border-input">
                                    <HugeiconsIcon icon={isPrinting ? Loading03Icon : PrinterIcon}
                                                   data-icon="inline-start"
                                                   className={isPrinting ? 'animate-spin' : undefined}/>
                                    Print Labels:
                                </ButtonGroupText>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => handlePrintCreatedLabel(1)}
                                    disabled={isPrinting || !isConnected || !createdLocation}
                                    className="bg-primary-foreground px-3"
                                >
                                    1x
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => handlePrintCreatedLabel(2)}
                                    disabled={isPrinting || !isConnected || !createdLocation}
                                    className="bg-primary-foreground px-3"
                                >
                                    2x
                                </Button>
                            </ButtonGroup>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <span>If this is <b>NOT</b> a root location:</span>
                        </div>

                        <div className="flex justify-center">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setIsParentDialogOpen(true)}
                                disabled={!createdLocation}
                            >
                                <HugeiconsIcon icon={LandPlotIcon} data-icon="inline-start"/>
                                Set Parent Location
                            </Button>
                        </div>
                    </div>
                    <DialogFooter className="flex flex-col flex-wrap gap-2 sm:flex-row sm:justify-between">
                        <div className="flex items-center gap-2">
                            <Button type="button" onClick={handleCreateAnother}>
                                Create Another
                            </Button>
                        </div>
                        <div className="flex items-center gap-2">
                            {createdLocation && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => router.push(`/location/${encodeURIComponent(createdLocation.id)}`)}
                                >
                                    Go to Location
                                </Button>
                            )}
                            <Button type="button" variant="secondary" onClick={() => router.push('/locations')}>
                                Locations List
                            </Button>

                        </div>
                    </DialogFooter>
                    {createdLocation && (
                        <ChangeLocationParentDialog
                            locationId={createdLocation.id}
                            locationName={createdLocation.name}
                            open={isParentDialogOpen}
                            onOpenChange={setIsParentDialogOpen}
                        />
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}