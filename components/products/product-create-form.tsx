'use client';

import * as React from 'react';
import {useRouter} from 'next/navigation';
import {getAccessToken} from '@/lib/auth/access-token';
import {useApolloClient, useMutation} from '@apollo/client/react';
import {useForm} from 'react-hook-form';
import {zodResolver} from '@hookform/resolvers/zod';
import {HugeiconsIcon} from '@hugeicons/react';
import {
    Add01Icon,
    BadgeInfoIcon,
    BookSearchIcon,
    Camera01Icon,
    CheckmarkCircle02Icon,
    FlipPhoneIcon,
    HoldPhoneIcon,
    InformationCircleIcon,
    Loading03Icon,
    Location08Icon,
    PrinterIcon,
    PrinterXIcon,
    UserIcon,
} from '@hugeicons/core-free-icons';

import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {Card, CardContent, CardDescription, CardHeader, CardTitle,} from '@/components/ui/card';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue,} from '@/components/ui/select';
import {Field, FieldDescription, FieldError, FieldGroup, FieldLabel} from '@/components/ui/field';
import {toast} from '@/components/ui/toast';
import {printerNotConnected} from '@/lib/printer/quick-print';
import {usePrinter} from '@/hooks/use-printer';
import {
    getLabelAutoprint,
    getLastLocation,
    type RememberedLocation,
    setLastLocation,
    useLabelAutoprintEnabled,
} from '@/hooks/use-local-configuration';
import {type LocationSelectItem, lookupLocationById} from '@/app/locations/location-queries';
import {getLocationTitle, LocationSelect} from '@/components/locations/location-select';
import {CREATE_PRODUCT, LOOKUP_PRODUCT_BY_IMEI} from '@/app/products/new/queries';
import {productFormSchema, type ProductFormValues, productImeiSchema,} from '@/lib/validations/product';
import {type ModelItem, ModelSelectOrCreate,} from '@/components/products/model-select-or-create';
import {type DonorItem, DonorSelectOrCreate,} from '@/components/products/donor-select-or-create';
import {ProductImageCapture} from '@/components/products/product-image-capture';
import {ChangeProductLocationDialog} from '@/components/products/change-product-location-dialog';
import {ButtonGroup, ButtonGroupText} from "../ui/button-group";
import {Label} from "@/components/ui/label";
import {Alert, AlertDescription, AlertTitle} from "@/components/ui/alert";
import {productLabelTemplate} from '@/lib/printer/label-templates';
import {invalidateProductCache} from '@/lib/apollo/product-cache';
import {UnsavedChangesGuard} from '@/components/unsaved-changes-guard';

export interface CreatedProductItem {
    id: string;
    imei?: string | null;
    description?: string | null;
    note?: string | null;
    status?: string | null;
    image_reference?: {
        id: string;
    } | null;
    model_id?: {
        id: string;
        name?: string | null;
        display_name?: string | null;
        slug?: string | null;
        brand_id?: {
            id?: string;
            name?: string | null;
        } | null;
    } | null;
    donor_id?: {
        id: string;
        name?: string | null;
        slug?: string | null;
    } | null;
    location?: {
        id: string;
        name?: string | null;
        slug?: string | null;
        type?: string | null;
    } | null;
}

function emptyFormValues(location: RememberedLocation | null): ProductFormValues {
    return {
        model: null,
        donor_id: null,
        location,
        imei: '',
        description: '',
        note: '',
        status: 'published',
        image_reference: null,
    };
}

const statusItems = {
    draft: 'Draft (Private)',
    published: 'Published (Public)',
    archived: 'Archived',
};

interface ExistingProductLookup {
    id: string;
    imei: string | null;
    model_id?: {
        name: string | null;
        display_name: string | null;
        brand_id?: { name: string | null } | null;
    } | null;
}

export function ProductCreateForm() {
    const router = useRouter();
    const {isConnected, isPrinting, printLabel} = usePrinter();
    const isLabelAutoprintEnabled = useLabelAutoprintEnabled();
    const apolloClient = useApolloClient();

    const [scanImei, setScanImei] = React.useState('');
    const [checkedImei, setCheckedImei] = React.useState<string | null>(null);
    const [isCheckingImei, setIsCheckingImei] = React.useState(false);
    const [imeiLookupError, setImeiLookupError] = React.useState<string | null>(null);
    const [duplicateProduct, setDuplicateProduct] = React.useState<ExistingProductLookup | null>(null);
    const [isDuplicateDialogOpen, setIsDuplicateDialogOpen] = React.useState(false);
    const isCheckingImeiRef = React.useRef(false);
    const imeiInputRef = React.useRef<HTMLInputElement>(null);
    const shouldFocusImeiAfterSuccessCloseRef = React.useRef(false);

    const [createdProduct, setCreatedProduct] = React.useState<CreatedProductItem | null>(null);
    const [createdProductLocation, setCreatedProductLocation] = React.useState<{
        id: string;
        name: string | null
    } | null>(null);
    const [isLocationDialogOpen, setIsLocationDialogOpen] = React.useState(false);
    const [isSuccessDialogOpen, setIsSuccessDialogOpen] = React.useState(false);
    const [isImageUploading, setIsImageUploading] = React.useState(false);

    const [createProduct, {loading: isSubmitting}] = useMutation<{
        create_product_item: CreatedProductItem;
    }>(CREATE_PRODUCT);

    // True while the selected location is the one remembered from the last Product or Asset, not picked for this one.
    const [isLocationSuggested, setIsLocationSuggested] = React.useState(false);

    const form = useForm<ProductFormValues>({
        resolver: zodResolver(productFormSchema),
        defaultValues: emptyFormValues(null),
    });

    const selectedModel = form.watch('model') as ModelItem | null;
    const selectedDonor = form.watch('donor_id') as DonorItem | null;
    const selectedLocation = form.watch('location') as LocationSelectItem | null;

    // localStorage isn't readable while rendering on the server, so the suggestion is applied after mount. It goes in
    // as the form's defaults, so a suggested location doesn't count as an unsaved change.
    React.useEffect(() => {
        const remembered = getLastLocation();
        if (!remembered) return;

        form.reset(emptyFormValues(remembered));
        setIsLocationSuggested(true);

        // The location may have been deleted or hidden since; drop the suggestion if so.
        let active = true;
        void lookupLocationById(apolloClient, remembered.id).then((location) => {
            if (!active || location) return;
            if (getLastLocation()?.id === remembered.id) setLastLocation(null);
            if ((form.getValues('location') as LocationSelectItem | null)?.id === remembered.id) {
                form.reset({...form.getValues(), location: null});
                setIsLocationSuggested(false);
            }
        }).catch(() => {
            // Offline or a server error says nothing about the location, so keep suggesting it.
        });
        return () => {
            active = false;
        };
    }, [apolloClient, form]);

    const continueWithImei = (imei: string) => {
        setCheckedImei(imei);
        form.setValue('imei', imei, {shouldDirty: false, shouldValidate: true});
    };

    const handleImeiCheck = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (isCheckingImeiRef.current) return;

        const parsedImei = productImeiSchema.safeParse(scanImei);
        if (!parsedImei.success) {
            setImeiLookupError(parsedImei.error.issues[0]?.message ?? 'Enter an IMEI or serial number.');
            return;
        }

        const imei = parsedImei.data;
        isCheckingImeiRef.current = true;
        setIsCheckingImei(true);
        setScanImei(imei);
        setImeiLookupError(null);

        try {
            const result = await apolloClient.query<{ product: ExistingProductLookup[] }, { imei: string }>({
                query: LOOKUP_PRODUCT_BY_IMEI,
                variables: {imei},
                fetchPolicy: 'network-only',
            });
            const existingProduct = result.data?.product[0];

            if (existingProduct) {
                setDuplicateProduct(existingProduct);
                setIsDuplicateDialogOpen(true);
            } else {
                continueWithImei(imei);
            }
        } catch {
            setImeiLookupError('Could not check this IMEI / serial number. Please try again.');
        } finally {
            isCheckingImeiRef.current = false;
            setIsCheckingImei(false);
        }
    };

    const handleSkipImei = () => {
        if (isCheckingImeiRef.current) return;
        setScanImei('');
        setImeiLookupError(null);
        continueWithImei('');
    };

    const handleRescan = () => {
        setIsDuplicateDialogOpen(false);
        setDuplicateProduct(null);
        setCheckedImei(null);
        setScanImei('');
        setImeiLookupError(null);
        form.setValue('imei', '', {shouldDirty: false, shouldValidate: false});
        window.scrollTo(0, 0);
    };

    const handleModelChange = (model: ModelItem | null) => {
        form.setValue('model', model, {shouldValidate: true});
    };

    const handleDonorChange = (donor: DonorItem | null) => {
        form.setValue('donor_id', donor, {shouldValidate: true});
    };

    const handleLocationChange = (location: LocationSelectItem | null) => {
        form.setValue('location', location, {shouldValidate: true, shouldDirty: true});
        setIsLocationSuggested(false);
    };

    const onSubmit = async (values: ProductFormValues) => {
        if (!values.model || checkedImei === null || values.imei !== checkedImei) return;
        if (createdProduct || isImageUploading) return;
        try {
            const res = await createProduct({
                variables: {
                    data: {
                        // "Why on earth are we passing slug through?", you ask -
                        // it's because the GraphQL API requires it as it's a mandatory field.
                        // This can be removed if (when) we change to the REST API instead.
                        model_id: {id: values.model.id, slug: values.model.slug},
                        donor_id: values.donor_id ? {id: values.donor_id.id} : undefined,
                        location: values.location
                            ? {id: values.location.id, slug: (values.location as LocationSelectItem).slug ?? undefined}
                            : undefined,
                        imei: checkedImei || undefined,
                        description: values.description?.trim() || undefined,
                        note: values.note?.trim() || undefined,
                        status: values.status,
                        // Same stupidity here
                        image_reference: values.image_reference ? {
                            id: values.image_reference.id,
                            storage: values.image_reference.storage,
                            filename_download: values.image_reference.filename_download
                        } : undefined,
                    },
                },
            });

            const created = res?.data?.create_product_item;
            if (created) {
                void invalidateProductCache(apolloClient);
                toast.add({
                    type: 'success',
                    description: `Product #${created.id} registered successfully`,
                });
                setCreatedProduct(created);
                setCreatedProductLocation(created.location ? {
                    id: created.location.id,
                    name: created.location.name ?? null,
                } : null);
                // The next product starts where this one went, or with no suggestion if it had no location.
                const chosen = values.location as LocationSelectItem | null | undefined;
                setLastLocation(chosen ? {
                    id: chosen.id,
                    name: chosen.name ?? null,
                    slug: chosen.slug ?? null,
                    type: chosen.type ?? null,
                } : null);
                setIsLocationDialogOpen(false);
                setIsSuccessDialogOpen(true);
                if (getLabelAutoprint()) {
                    void handlePrintCreatedLabel(2, created);
                }
            }
        } catch (err: unknown) {
            const errorMessage = err instanceof Error ? err.message : 'Failed to create product';
            toast.add({
                type: 'error',
                description: errorMessage,
            });
        }
    };

    const handleFormSubmit = (event: React.FormEvent<HTMLFormElement>) => {
        if (checkedImei === null) {
            void handleImeiCheck(event);
            return;
        }
        void form.handleSubmit(onSubmit)(event);
    };

    const handlePrintCreatedLabel = async (copies: number, productToPrint = createdProduct) => {
        if (!productToPrint) return;
        if (!isConnected) {
            toast.add(printerNotConnected());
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
            const ok = await printLabel(productToPrint, productLabelTemplate, {copies});
            if (ok) {
                toast.add({
                    type: 'success',
                    description: `Labels printed.`,
                });
            } else {
                toast.add({
                    type: 'error',
                    description: 'Label print failed.',
                });
            }
        } catch {
            toast.add({
                type: 'error',
                description: 'An error occurred while printing the label.',
            });
        }
    };

    const handleCreateAnother = () => {
        shouldFocusImeiAfterSuccessCloseRef.current = true;
        setIsSuccessDialogOpen(false);
        setCreatedProduct(null);
        setCreatedProductLocation(null);
        setIsLocationDialogOpen(false);
        setScanImei('');
        setCheckedImei(null);
        setImeiLookupError(null);
        setDuplicateProduct(null);
        setIsDuplicateDialogOpen(false);
        isCheckingImeiRef.current = false;
        const remembered = getLastLocation();
        form.reset(emptyFormValues(remembered));
        setIsLocationSuggested(remembered !== null);
        // Scroll back to the top of the form, ready for the next one.
        window.scrollTo(0, 0);
    };

    // Ask before leaving once anything is entered, until it is saved.
    const hasUnsavedChanges = (form.formState.isDirty || checkedImei !== null) && !createdProduct && !isSubmitting;

    return (
        <div className="w-full max-w-6xl space-y-6">
            <UnsavedChangesGuard active={hasUnsavedChanges} subject="product"/>
            {!isConnected && <Alert
                className="border-warning/30 bg-warning/10 after:bg-warning">
                <HugeiconsIcon icon={PrinterXIcon} strokeWidth={2}/>
                <AlertTitle>Printer Missing in Action</AlertTitle>
                <AlertDescription>You don&#39;t seem to have a label printer connected. While you can still create new
                    Products, we strongly recommend you connect a label printer before continuing.</AlertDescription>
            </Alert>}
            <form onSubmit={handleFormSubmit} className="space-y-6">
                <div className="flex flex-col gap-6 xl:flex-row xl:items-stretch">
                    <Card className="min-w-0 rounded-none border-border shadow-xs xl:flex-1">
                        <CardHeader className="pb-3">
                            <CardTitle className="flex items-center gap-2 text-base font-semibold">
                                <HugeiconsIcon icon={BookSearchIcon} className="size-4 text-primary"/>
                                Scan IMEI / Serial Number
                            </CardTitle>
                            <CardDescription>
                                {checkedImei === null
                                    ? 'Scan or enter the product identifier to check whether it is already in the collection, or skip if unavailable.'
                                    : checkedImei
                                        ? 'This identifier has been checked against the collection.'
                                        : 'No IMEI / serial number will be saved for this product.'}
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="space-y-4">
                                <Field>
                                    <FieldLabel htmlFor="imei-scan">IMEI / Serial Number</FieldLabel>
                                    <Input
                                        ref={imeiInputRef}
                                        id="imei-scan"
                                        value={checkedImei === null ? scanImei : checkedImei}
                                        onChange={(event) => {
                                            setScanImei(event.target.value);
                                            setImeiLookupError(null);
                                        }}
                                        onFocus={(event) => {
                                            if (checkedImei === null) event.currentTarget.select();
                                        }}
                                        readOnly={checkedImei !== null}
                                        placeholder="e.g. 352093008355021"
                                        maxLength={64}
                                        className="font-mono"
                                        disabled={checkedImei !== null || isCheckingImei || isSubmitting}
                                        aria-invalid={!!imeiLookupError}
                                        aria-describedby={imeiLookupError
                                            ? 'imei-scan-hint imei-scan-error'
                                            : 'imei-scan-hint'}
                                        autoFocus
                                    />
                                    <FieldDescription id="imei-scan-hint">
                                        Tip: You can use a barcode scanner here!
                                    </FieldDescription>
                                    {imeiLookupError && (
                                        <FieldError id="imei-scan-error">{imeiLookupError}</FieldError>
                                    )}
                                </Field>
                                {checkedImei === null ? (
                                    <div className="flex gap-2">
                                        <Button type="submit" disabled={isCheckingImei || isSubmitting}
                                                className="gap-2">
                                            {isCheckingImei ? (
                                                <>
                                                    <HugeiconsIcon icon={Loading03Icon}
                                                                   className="size-4 animate-spin"/>
                                                    Checking...
                                                </>
                                            ) : 'Check IMEI / Serial'}
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            onClick={handleSkipImei}
                                            disabled={isCheckingImei || isSubmitting}
                                        >
                                            Skip
                                        </Button>
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-3">
                                        <Button type="button" variant="outline" onClick={handleRescan}
                                                disabled={isSubmitting}>
                                            Change
                                        </Button>
                                    </div>
                                )}
                            </div>
                        </CardContent>
                    </Card>

                    <fieldset
                        disabled={checkedImei === null || isSubmitting}
                        className={`min-w-0 border-0 p-0 transition-opacity xl:flex-1 ${checkedImei === null ? 'opacity-50' : 'opacity-100'}`}
                    >
                        {/* Section 1: Model */}
                        <Card className="rounded-none border-border shadow-xs xl:h-full">
                            <CardHeader className="pb-3">
                                <CardTitle className="flex items-center gap-2 text-base font-semibold">
                                    <HugeiconsIcon icon={FlipPhoneIcon} className="size-4 text-primary"/>
                                    Model
                                    <span className="text-destructive">*</span>
                                </CardTitle>
                                <CardDescription>
                                    Search for an existing phone model, or register a new entry.
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <Field>
                                    <ModelSelectOrCreate
                                        onChange={handleModelChange}
                                        selectedModel={selectedModel}
                                        disabled={checkedImei === null || isSubmitting}
                                        error={form.formState.errors.model?.message as string | undefined}
                                    />
                                </Field>
                            </CardContent>
                        </Card>
                    </fieldset>
                </div>

                <fieldset
                    disabled={checkedImei === null || isSubmitting}
                    className={`min-w-0 space-y-6 border-0 p-0 transition-opacity ${checkedImei === null ? 'opacity-50' : 'opacity-100'}`}
                >
                    {/* Section 2: Donor */}
                    <Card className="rounded-none border-border shadow-xs">
                        <CardHeader className="pb-3">
                            <CardTitle className="flex items-center gap-2 text-base font-semibold">
                                <HugeiconsIcon icon={UserIcon} className="size-4 text-primary"/>
                                Donor
                            </CardTitle>
                            <CardDescription>
                                Record the donor of this product.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <FieldGroup className="gap-4">
                                <Field>
                                    <DonorSelectOrCreate
                                        onChange={handleDonorChange}
                                        selectedDonor={selectedDonor}
                                        disabled={checkedImei === null || isSubmitting}
                                        error={form.formState.errors.donor_id?.message as string | undefined}
                                    />
                                </Field>
                            </FieldGroup>
                        </CardContent>
                    </Card>

                    {/* Section 3: Product */}
                    <Card className="rounded-none border-border shadow-xs">
                        <CardHeader className="pb-3">
                            <CardTitle className="flex items-center gap-2 text-base font-semibold">
                                <HugeiconsIcon icon={BadgeInfoIcon} className="size-4 text-primary"/>
                                Physical Inventory Details
                            </CardTitle>
                            <CardDescription>
                                Set the publication status, record the product’s physical condition, and where it is
                                stored.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <FieldGroup className="gap-4">
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <Field>
                                        <FieldLabel htmlFor="product-status">Publication Status</FieldLabel>
                                        <Select
                                            items={statusItems}
                                            value={form.watch('status')}
                                            onValueChange={(val) => {
                                                if (val) form.setValue('status', val as 'draft' | 'published' | 'archived');
                                            }}
                                            disabled={checkedImei === null || isSubmitting}
                                        >
                                            <SelectTrigger id="product-status">
                                                <SelectValue placeholder="Select Status"/>
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="draft">Draft (Private)</SelectItem>
                                                <SelectItem value="published">Published (Public)</SelectItem>
                                                <SelectItem value="archived">Archived</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </Field>
                                </div>

                                <Field>
                                    <FieldLabel htmlFor="product-description">Physical Condition & Distinctive
                                        Traits</FieldLabel>
                                    <Textarea
                                        id="product-description"
                                        placeholder="e.g. Black housing, minor scuff on top bezel, includes original lithium battery and antenna..."
                                        rows={3}
                                        {...form.register('description')}
                                        disabled={checkedImei === null || isSubmitting}
                                        aria-invalid={!!form.formState.errors.description}
                                    />
                                    {form.formState.errors.description && (
                                        <FieldError>{form.formState.errors.description.message}</FieldError>
                                    )}
                                </Field>

                                <Field>
                                    <FieldLabel htmlFor="product-note">Internal Notes</FieldLabel>
                                    <Textarea
                                        id="product-note"
                                        placeholder="Internal notes, acquisition history, etc (e.g. Bin B4, donated during 2026 campaign)..."
                                        rows={3}
                                        {...form.register('note')}
                                        disabled={checkedImei === null || isSubmitting}
                                        aria-invalid={!!form.formState.errors.note}
                                    />
                                    {form.formState.errors.note && (
                                        <FieldError>{form.formState.errors.note.message}</FieldError>
                                    )}
                                </Field>

                                {/* Sub-card: Location */}
                                <Card
                                    className="rounded-none border-border bg-muted/30 shadow-none">
                                    <CardHeader className="pb-3">
                                        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                                            <HugeiconsIcon icon={Location08Icon} className="size-4 text-primary"/>
                                            Location
                                        </CardTitle>
                                        <CardDescription>
                                            Where this product will be stored. Optional - you can also set it after
                                            registering.
                                        </CardDescription>
                                    </CardHeader>
                                    <CardContent>
                                        <Field>
                                            <LocationSelect
                                                selectedLocation={selectedLocation}
                                                onChange={handleLocationChange}
                                                disabled={checkedImei === null || isSubmitting}
                                                error={form.formState.errors.location?.message as string | undefined}
                                            />
                                            {isLocationSuggested && selectedLocation && (
                                                <FieldDescription>
                                                    Remembered from last time - <b>you might want to change this!</b>
                                                </FieldDescription>
                                            )}
                                        </Field>
                                    </CardContent>
                                </Card>
                            </FieldGroup>
                        </CardContent>
                    </Card>

                    {/* Section 4: Specimen Photography */}
                    <Card className="rounded-none border-border shadow-xs">
                        <CardHeader className="pb-3">
                            <CardTitle className="flex items-center gap-2 text-base font-semibold">
                                <HugeiconsIcon icon={Camera01Icon} className="size-4 text-primary"/>
                                Reference Photo
                            </CardTitle>
                            <CardDescription>
                                Capture or upload a reference photo.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <ProductImageCapture
                                getAccessToken={getAccessToken}
                                value={form.watch('image_reference')}
                                onChange={(file) => form.setValue('image_reference', file || null, {
                                    shouldValidate: true,
                                    shouldDirty: true
                                })}
                                onUploadingChange={setIsImageUploading}
                                disabled={checkedImei === null || isSubmitting}
                            />
                        </CardContent>
                    </Card>

                    {/* Submit Actions */}
                    <div className="flex flex-col gap-3 pt-2">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center justify-end">
                            {isLabelAutoprintEnabled && (
                                <Alert className="flex-1 sm:max-w-64 py-2">
                                    <HugeiconsIcon icon={InformationCircleIcon} className="size-4"/>
                                    <AlertTitle>Label Autoprint is on</AlertTitle>
                                </Alert>
                            )}
                            <Button
                                type="submit"
                                disabled={checkedImei === null || isSubmitting || isImageUploading}
                                className="gap-2 sm:min-w-40"
                            >
                                {isSubmitting ? (
                                    <>
                                        <HugeiconsIcon icon={Loading03Icon} className="size-4 animate-spin"/>
                                        Registering...
                                    </>
                                ) : isImageUploading ? (
                                    <>
                                        <HugeiconsIcon icon={Loading03Icon} className="size-4 animate-spin"/>
                                        Uploading Photo...
                                    </>
                                ) : (
                                    <>
                                        <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-4"/>
                                        Register Product
                                    </>
                                )}
                            </Button>
                        </div>

                    </div>
                </fieldset>
            </form>

            <Dialog
                open={isDuplicateDialogOpen}
                onOpenChange={(open) => {
                    if (open) setIsDuplicateDialogOpen(true);
                }}
            >
                <DialogContent className="sm:max-w-xl" showCloseButton={false}>
                    <DialogHeader>
                        <DialogTitle>Product already exists</DialogTitle>
                        <DialogDescription>
                            A product with this IMEI / serial number is already in the collection. If you are certain
                            this is expected (for example, early prototypes), continue anyway.
                        </DialogDescription>
                    </DialogHeader>
                    {duplicateProduct && (
                        <div className="space-y-2 rounded border border-border bg-muted/40 p-3 text-sm">
                            <div className="flex items-center justify-between gap-4">
                                <span className="text-muted-foreground">Product ID</span>
                                <span className="font-mono">#{duplicateProduct.id}</span>
                            </div>
                            <div className="flex items-center justify-between gap-4">
                                <span className="text-muted-foreground">Model</span>
                                <span className="text-right">
                                    {duplicateProduct.model_id?.brand_id?.name ? `${duplicateProduct.model_id.brand_id.name} ` : ''}
                                    {duplicateProduct.model_id?.name || duplicateProduct.model_id?.display_name || '—'}
                                </span>
                            </div>
                        </div>
                    )}
                    <DialogFooter>
                        <Button type="button" onClick={handleRescan}>
                            I messed up! Go back!
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            onClick={() => {
                                if (!duplicateProduct) return;
                                continueWithImei(scanImei);
                                setIsDuplicateDialogOpen(false);
                            }}
                        >
                            Continue anyway
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Post-Creation Success Dialog */}
            <Dialog
                open={isSuccessDialogOpen}
                onOpenChange={(open) => {
                    if (open) {
                        setIsSuccessDialogOpen(true);
                    } else {
                        handleCreateAnother();
                    }
                }}
            >
                <DialogContent
                    className="sm:max-w-xl"
                    finalFocus={() => {
                        if (!shouldFocusImeiAfterSuccessCloseRef.current) return null;
                        shouldFocusImeiAfterSuccessCloseRef.current = false;
                        return imeiInputRef.current;
                    }}
                >
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-primary">
                            <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-5"/>
                            Product {createdProduct ? "#" + createdProduct.id : ""} Registered
                        </DialogTitle>
                        <DialogDescription>
                            What would you like to do next?
                        </DialogDescription>
                        <p className="flex items-center gap-1.5 text-sm" data-testid="created-location">
                            <HugeiconsIcon icon={Location08Icon} className="size-4 shrink-0 text-muted-foreground"/>
                            {createdProductLocation ? (
                                <span>
                                    Recorded to <strong>{getLocationTitle(createdProductLocation)}</strong>
                                </span>
                            ) : (
                                <span className="text-muted-foreground">No location recorded yet.</span>
                            )}
                        </p>
                    </DialogHeader>

                    {/*{createdProduct && (*/}
                    {/*    <div className="space-y-3 rounded border border-border bg-muted/40 p-3 text-sm">*/}
                    {/*        <div className="flex items-center justify-between">*/}
                    {/*            <span className="text-muted-foreground">Product ID:</span>*/}
                    {/*            <span className="font-mono font-medium">#{createdProduct.id}</span>*/}
                    {/*        </div>*/}
                    {/*        <div className="flex items-center justify-between">*/}
                    {/*            <span className="text-muted-foreground">Model:</span>*/}
                    {/*            <span className="font-medium">*/}
                    {/*                {createdProduct.model_id?.brand_id?.name ? `${createdProduct.model_id.brand_id.name} ` : ''}*/}
                    {/*                {createdProduct.model_id?.name || createdProduct.model_id?.display_name || '—'}*/}
                    {/*            </span>*/}
                    {/*        </div>*/}
                    {/*        {createdProduct.imei && (*/}
                    {/*            <div className="flex items-center justify-between">*/}
                    {/*                <span className="text-muted-foreground">IMEI / Serial:</span>*/}
                    {/*                <span className="font-mono text-xs">{createdProduct.imei}</span>*/}
                    {/*            </div>*/}
                    {/*        )}*/}
                    {/*        <div className="flex items-center justify-between">*/}
                    {/*            <span className="text-muted-foreground">Status:</span>*/}
                    {/*            <Badge variant={createdProduct.status === 'published' ? 'default' : 'secondary'}>*/}
                    {/*                {createdProduct.status || 'draft'}*/}
                    {/*            </Badge>*/}
                    {/*        </div>*/}
                    {/*        {createdProduct.image_reference?.id && (*/}
                    {/*            <div className="flex items-center justify-between">*/}
                    {/*                <span className="text-muted-foreground">Photo Attached:</span>*/}
                    {/*                <span*/}
                    {/*                    className="font-mono text-xs text-emerald-600 flex items-center gap-1 font-medium">*/}
                    {/*                    <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-3.5"/>*/}
                    {/*                    #{createdProduct.image_reference.id}*/}
                    {/*                </span>*/}
                    {/*            </div>*/}
                    {/*        )}*/}
                    {/*    </div>*/}
                    {/*)}*/}
                    <div className="flex flex-wrap items-center gap-2">
                        <ButtonGroup>
                            <ButtonGroupText render={<Label/>}
                                             className="border-input">{isPrinting ? (
                                <HugeiconsIcon icon={Loading03Icon} className="size-4 animate-spin"/>
                            ) : (
                                <HugeiconsIcon icon={PrinterIcon} className="size-4"/>
                            )}
                                Print Labels:
                            </ButtonGroupText>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => handlePrintCreatedLabel(1)}
                                disabled={isPrinting || !isConnected}
                                className="px-3 bg-primary-foreground"
                            >

                                1x
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => handlePrintCreatedLabel(2)}
                                disabled={isPrinting || !isConnected}
                                className="px-3 bg-primary-foreground"
                            >
                                2x
                            </Button>
                        </ButtonGroup>
                        <Button
                            type="button"
                            variant="outline"
                            className="bg-primary-foreground"
                            onClick={() => setIsLocationDialogOpen(true)}
                            disabled={!createdProduct}
                        >
                            <HugeiconsIcon icon={Location08Icon}/>
                            {createdProductLocation ? 'Change Location' : 'Set Location'}
                        </Button>
                    </div>
                    <DialogFooter>
                        <Button
                            type="button"
                            onClick={handleCreateAnother}
                            className="gap-1"
                        >
                            <HugeiconsIcon icon={Add01Icon} className="size-3.5"/>
                            Add Another
                        </Button>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => router.push('/products')}
                        >
                            <HugeiconsIcon icon={HoldPhoneIcon} className="size-3.5"/>
                            Products List
                        </Button>
                    </DialogFooter>
                    {createdProduct && <ChangeProductLocationDialog
                        productId={createdProduct.id}
                        currentLocation={createdProductLocation}
                        open={isLocationDialogOpen}
                        onOpenChange={setIsLocationDialogOpen}
                        onLocationChanged={(location) => {
                            setCreatedProductLocation({id: location.id, name: location.name});
                            // Where it was moved to is where the next one probably goes.
                            setLastLocation(location);
                        }}
                    />}
                </DialogContent>
            </Dialog>
        </div>
    );
}
