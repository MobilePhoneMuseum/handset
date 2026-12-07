'use client';

import * as React from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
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
    InformationCircleIcon,
    Loading03Icon,
    Location08Icon,
    PackageIcon,
    PrinterIcon,
    PrinterXIcon,
} from '@hugeicons/core-free-icons';

import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {Switch} from '@/components/ui/switch';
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
import {
    Field,
    FieldContent,
    FieldDescription,
    FieldError,
    FieldGroup,
    FieldLabel,
    FieldTitle,
} from '@/components/ui/field';
import {Alert, AlertDescription, AlertTitle} from '@/components/ui/alert';
import {ButtonGroup, ButtonGroupText} from '@/components/ui/button-group';
import {Label} from '@/components/ui/label';
import {toast} from '@/components/ui/toast';
import {printerNotConnected} from '@/lib/printer/quick-print';
import {ProductImageCapture} from '@/components/products/product-image-capture';
import {ProductSelect} from '@/components/assets/product-select';
import {AssetTypeCombobox} from '@/components/assets/asset-type-combobox';
import {ChangeAssetLocationDialog} from '@/components/assets/change-asset-location-dialog';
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
import {getAccessToken} from '@/lib/auth/access-token';
import {invalidateAssetCache} from '@/lib/apollo/asset-cache';
import {assetLabelTemplate} from '@/lib/printer/label-templates';
import {ASSET_LIFECYCLE_LABELS, ASSET_LIFECYCLES, DEFAULT_ASSET_LIFECYCLE} from '@/lib/asset-lifecycle';
import {UnsavedChangesGuard} from '@/components/unsaved-changes-guard';
import {
    assetFormSchema,
    type AssetFormValues,
    assetSerialSchema,
    buildAssetCreateInput,
} from '@/lib/validations/asset';
import {
    type AssetDetails,
    CREATE_ASSET,
    type DuplicateAssetLookup,
    LOOKUP_ASSET_BY_SERIAL,
    type ProductSelectItem,
} from '@/app/assets/queries';

function emptyFormValues(location: RememberedLocation | null): AssetFormValues {
    return {
        name: '',
        type: '',
        serial: '',
        lifecycle: DEFAULT_ASSET_LIFECYCLE,
        is_museum_article: false,
        description: '',
        product: null,
        location,
        reference_photo: null,
    };
}

export function AssetCreateForm() {
    const router = useRouter();
    const apolloClient = useApolloClient();
    const {isConnected, isPrinting, printLabel} = usePrinter();
    const isLabelAutoprintEnabled = useLabelAutoprintEnabled();
    const [createAsset, {loading: isSubmitting}] = useMutation(CREATE_ASSET);

    const [scanSerial, setScanSerial] = React.useState('');
    const [checkedSerial, setCheckedSerial] = React.useState<string | null>(null);
    const [isCheckingSerial, setIsCheckingSerial] = React.useState(false);
    const [serialLookupError, setSerialLookupError] = React.useState<string | null>(null);
    const [duplicateAsset, setDuplicateAsset] = React.useState<DuplicateAssetLookup | null>(null);
    const isCheckingSerialRef = React.useRef(false);
    const serialInputRef = React.useRef<HTMLInputElement>(null);
    const shouldFocusSerialAfterSuccessCloseRef = React.useRef(false);

    const [createdAsset, setCreatedAsset] = React.useState<AssetDetails | null>(null);
    const [createdAssetLocation, setCreatedAssetLocation] = React.useState<{
        id: string;
        name: string | null
    } | null>(null);
    const [isLocationDialogOpen, setIsLocationDialogOpen] = React.useState(false);
    const [isImageUploading, setIsImageUploading] = React.useState(false);

    // True while the selected location is the one remembered from the last Product or Asset, not picked for this one.
    const [isLocationSuggested, setIsLocationSuggested] = React.useState(false);

    const form = useForm<AssetFormValues>({
        resolver: zodResolver(assetFormSchema),
        defaultValues: emptyFormValues(null),
    });
    const {errors} = form.formState;
    const selectedProduct = form.watch('product') as ProductSelectItem | null;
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
    const isLocked = checkedSerial === null || isSubmitting;

    const continueWithSerial = (serial: string) => {
        setCheckedSerial(serial);
        form.setValue('serial', serial, {shouldDirty: false, shouldValidate: true});
    };

    const handleSerialCheck = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (isCheckingSerialRef.current) return;

        const parsedSerial = assetSerialSchema.safeParse(scanSerial);
        if (!parsedSerial.success) {
            setSerialLookupError(parsedSerial.error.issues[0]?.message ?? 'Enter a serial number.');
            return;
        }

        const serial = parsedSerial.data;
        isCheckingSerialRef.current = true;
        setIsCheckingSerial(true);
        setScanSerial(serial);
        setSerialLookupError(null);

        try {
            const result = await apolloClient.query({
                query: LOOKUP_ASSET_BY_SERIAL,
                variables: {serial},
                fetchPolicy: 'network-only',
            });
            const existingAsset = result.data?.asset[0];

            if (existingAsset) {
                setDuplicateAsset(existingAsset);
            } else {
                continueWithSerial(serial);
            }
        } catch {
            setSerialLookupError('Could not check this serial number. Please try again.');
        } finally {
            isCheckingSerialRef.current = false;
            setIsCheckingSerial(false);
        }
    };

    const handleSkipSerial = () => {
        if (isCheckingSerialRef.current) return;
        setScanSerial('');
        setSerialLookupError(null);
        continueWithSerial('');
    };

    const handleRescan = () => {
        setDuplicateAsset(null);
        setCheckedSerial(null);
        setScanSerial('');
        setSerialLookupError(null);
        form.setValue('serial', '', {shouldDirty: false, shouldValidate: false});
        window.scrollTo(0, 0);
    };

    const handleLocationChange = (location: LocationSelectItem | null) => {
        form.setValue('location', location, {shouldValidate: true, shouldDirty: true});
        setIsLocationSuggested(false);
    };

    const onSubmit = async (values: AssetFormValues) => {
        if (checkedSerial === null || values.serial !== checkedSerial) return;
        if (createdAsset || isImageUploading) return;

        try {
            const res = await createAsset({variables: {data: buildAssetCreateInput(values)}});
            const created = res.data?.create_asset_item;
            if (!created) {
                toast.add({type: 'error', description: 'The asset was not created. Check your access and try again.'});
                return;
            }
            void invalidateAssetCache(apolloClient);
            toast.add({type: 'success', description: `Asset #${created.id} registered successfully`});
            setCreatedAsset(created);
            setCreatedAssetLocation(created.location ? {id: created.location.id, name: created.location.name} : null);
            // The next asset starts where this one went, or with no suggestion if it had no location.
            const chosen = values.location as LocationSelectItem | null | undefined;
            setLastLocation(chosen ? {
                id: chosen.id,
                name: chosen.name ?? null,
                slug: chosen.slug ?? null,
                type: chosen.type ?? null,
            } : null);
            setIsLocationDialogOpen(false);
            if (getLabelAutoprint()) {
                void handlePrintCreatedLabel(2, created);
            }
        } catch (err: unknown) {
            toast.add({type: 'error', description: err instanceof Error ? err.message : 'Failed to create asset'});
        }
    };

    const handleFormSubmit = (event: React.FormEvent<HTMLFormElement>) => {
        if (checkedSerial === null) {
            void handleSerialCheck(event);
            return;
        }
        void form.handleSubmit(onSubmit)(event);
    };

    const handlePrintCreatedLabel = async (copies: number, assetToPrint = createdAsset) => {
        if (!assetToPrint) return;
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
            const ok = await printLabel(assetToPrint, assetLabelTemplate, {copies});
            toast.add(ok
                ? {type: 'success', description: 'Labels printed.'}
                : {type: 'error', description: 'Label print failed.'});
        } catch {
            toast.add({type: 'error', description: 'An error occurred while printing the label.'});
        }
    };

    const handleCreateAnother = () => {
        shouldFocusSerialAfterSuccessCloseRef.current = true;
        setCreatedAsset(null);
        setCreatedAssetLocation(null);
        setIsLocationDialogOpen(false);
        setScanSerial('');
        setCheckedSerial(null);
        setSerialLookupError(null);
        setDuplicateAsset(null);
        isCheckingSerialRef.current = false;
        const remembered = getLastLocation();
        form.reset(emptyFormValues(remembered));
        setIsLocationSuggested(remembered !== null);
        window.scrollTo(0, 0);
    };

    // Ask before leaving once anything is entered, until it is saved.
    const hasUnsavedChanges = (form.formState.isDirty || checkedSerial !== null) && !createdAsset && !isSubmitting;

    return (
        <div className="w-full max-w-6xl space-y-6">
            <UnsavedChangesGuard active={hasUnsavedChanges} subject="asset"/>
            {!isConnected && <Alert
                className="border-warning/30 bg-warning/10 after:bg-warning">
                <HugeiconsIcon icon={PrinterXIcon} strokeWidth={2}/>
                <AlertTitle>Printer Missing in Action</AlertTitle>
                <AlertDescription>You don&#39;t seem to have a label printer connected. While you can still create new
                    Assets, we strongly recommend you connect a label printer before continuing.</AlertDescription>
            </Alert>}
            <form onSubmit={handleFormSubmit} className="space-y-6" noValidate>
                <div className="flex flex-col gap-6 xl:flex-row xl:items-stretch">
                    <Card className="min-w-0 rounded-none border-border shadow-xs xl:flex-1">
                        <CardHeader className="pb-3">
                            <CardTitle className="flex items-center gap-2 text-base font-semibold">
                                <HugeiconsIcon icon={BookSearchIcon} className="size-4 text-primary"/>
                                Scan Serial Number
                            </CardTitle>
                            <CardDescription>
                                {checkedSerial === null
                                    ? 'Scan or enter the serial number to check whether this asset is already registered, or skip if unavailable.'
                                    : checkedSerial
                                        ? 'This serial number has been checked against existing assets.'
                                        : 'No serial number will be saved for this asset.'}
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="space-y-4">
                                <Field>
                                    <FieldLabel htmlFor="serial-scan">Serial Number</FieldLabel>
                                    <Input
                                        ref={serialInputRef}
                                        id="serial-scan"
                                        value={checkedSerial === null ? scanSerial : checkedSerial}
                                        onChange={(event) => {
                                            setScanSerial(event.target.value);
                                            setSerialLookupError(null);
                                        }}
                                        onFocus={(event) => {
                                            if (checkedSerial === null) event.currentTarget.select();
                                        }}
                                        readOnly={checkedSerial !== null}
                                        maxLength={64}
                                        className="font-mono"
                                        disabled={checkedSerial !== null || isCheckingSerial || isSubmitting}
                                        aria-invalid={!!serialLookupError}
                                        aria-describedby={serialLookupError
                                            ? 'serial-scan-hint serial-scan-error'
                                            : 'serial-scan-hint'}
                                        autoFocus
                                    />
                                    <FieldDescription id="serial-scan-hint">
                                        Tip: You can use a barcode scanner here!
                                    </FieldDescription>
                                    {serialLookupError && (
                                        <FieldError id="serial-scan-error">{serialLookupError}</FieldError>
                                    )}
                                </Field>
                                {checkedSerial === null ? (
                                    <div className="flex gap-2">
                                        <Button type="submit" disabled={isCheckingSerial || isSubmitting}
                                                className="gap-2">
                                            {isCheckingSerial ? (
                                                <>
                                                    <HugeiconsIcon icon={Loading03Icon}
                                                                   className="size-4 animate-spin"/>
                                                    Checking...
                                                </>
                                            ) : 'Check Serial'}
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            onClick={handleSkipSerial}
                                            disabled={isCheckingSerial || isSubmitting}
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
                        disabled={isLocked}
                        className={`min-w-0 border-0 p-0 transition-opacity xl:flex-1 ${checkedSerial === null ? 'opacity-50' : 'opacity-100'}`}
                    >
                        <Card className="rounded-none border-border shadow-xs xl:h-full">
                            <CardHeader className="pb-3">
                                <CardTitle className="flex items-center gap-2 text-base font-semibold">
                                    <HugeiconsIcon icon={FlipPhoneIcon} className="size-4 text-primary"/>
                                    Associated Product?
                                </CardTitle>
                                <CardDescription>
                                    Optionally link this asset to an existing Product.
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <Field>
                                    <ProductSelect
                                        selectedProduct={selectedProduct}
                                        onChange={(product) => form.setValue('product', product)}
                                        disabled={isLocked}
                                    />
                                </Field>
                            </CardContent>
                        </Card>
                    </fieldset>
                </div>

                <fieldset
                    disabled={isLocked}
                    className={`min-w-0 space-y-6 border-0 p-0 transition-opacity ${checkedSerial === null ? 'opacity-50' : 'opacity-100'}`}
                >
                    <Card className="rounded-none border-border shadow-xs">
                        <CardHeader className="pb-3">
                            <CardTitle className="flex items-center gap-2 text-base font-semibold">
                                <HugeiconsIcon icon={BadgeInfoIcon} className="size-4 text-primary"/>
                                Asset Details
                            </CardTitle>
                            <CardDescription>
                                Describe the item so it can be recognised on the shelf, and record where it is stored.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <FieldGroup className="gap-4">
                                <Field data-invalid={!!errors.name}>
                                    <FieldLabel htmlFor="asset-name">
                                        Name <span className="text-destructive">*</span>
                                    </FieldLabel>
                                    <Input
                                        id="asset-name"
                                        placeholder="e.g. Display case lighting kit"
                                        {...form.register('name')}
                                        aria-invalid={!!errors.name}
                                    />
                                    {errors.name && <FieldError>{errors.name.message}</FieldError>}
                                </Field>
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <Field data-invalid={!!errors.type}>
                                        <FieldLabel htmlFor="asset-type">Type</FieldLabel>
                                        <AssetTypeCombobox
                                            id="asset-type"
                                            value={form.watch('type')}
                                            onChange={(type) => form.setValue('type', type, {shouldValidate: !!errors.type})}
                                            disabled={isLocked}
                                            invalid={!!errors.type}
                                        />
                                        {errors.type && <FieldError>{errors.type.message}</FieldError>}
                                    </Field>
                                    <Field>
                                        <FieldLabel htmlFor="asset-lifecycle">Lifecycle</FieldLabel>
                                        <Select
                                            items={ASSET_LIFECYCLE_LABELS}
                                            value={form.watch('lifecycle')}
                                            onValueChange={(value) => {
                                                if (value) form.setValue('lifecycle', value as AssetFormValues['lifecycle']);
                                            }}
                                            disabled={isLocked}
                                        >
                                            <SelectTrigger id="asset-lifecycle">
                                                <SelectValue placeholder="Select Lifecycle"/>
                                            </SelectTrigger>
                                            <SelectContent>
                                                {ASSET_LIFECYCLES.map((lifecycle) => (
                                                    <SelectItem key={lifecycle} value={lifecycle}>
                                                        {ASSET_LIFECYCLE_LABELS[lifecycle]}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </Field>
                                </div>
                                <FieldLabel htmlFor="asset-museum-article">
                                    <Field orientation="horizontal">
                                        <FieldContent>
                                            <FieldTitle>Museum Article</FieldTitle>
                                            <FieldDescription>
                                                Treat this asset as a museum piece - one that is not
                                                intended to be consumed or routinely used.
                                                For example, a model of a GSM antenna is a museum piece - a label
                                                printer is not. If in doubt, ask!
                                            </FieldDescription>
                                        </FieldContent>
                                        <Switch
                                            id="asset-museum-article"
                                            checked={form.watch('is_museum_article')}
                                            onCheckedChange={(checked) => form.setValue('is_museum_article', checked)}
                                            disabled={isLocked}
                                        />
                                    </Field>
                                </FieldLabel>
                                <Field data-invalid={!!errors.description}>
                                    <FieldLabel htmlFor="asset-description">Description</FieldLabel>
                                    <Textarea
                                        id="asset-description"
                                        rows={3}
                                        placeholder="Condition, contents, distinguishing marks..."
                                        {...form.register('description')}
                                        aria-invalid={!!errors.description}
                                    />
                                    {errors.description && <FieldError>{errors.description.message}</FieldError>}
                                </Field>

                                {/* Sub-card: Location */}
                                <Card className="rounded-none border-border bg-muted/30 shadow-none">
                                    <CardHeader className="pb-3">
                                        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                                            <HugeiconsIcon icon={Location08Icon} className="size-4 text-primary"/>
                                            Location
                                        </CardTitle>
                                        <CardDescription>
                                            Where this asset will be stored. Optional - you can also set it after
                                            registering.
                                        </CardDescription>
                                    </CardHeader>
                                    <CardContent>
                                        <Field>
                                            <LocationSelect
                                                selectedLocation={selectedLocation}
                                                onChange={handleLocationChange}
                                                disabled={isLocked}
                                                error={errors.location?.message as string | undefined}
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
                                value={form.watch('reference_photo')}
                                onChange={(file) => form.setValue('reference_photo', file || null)}
                                onUploadingChange={setIsImageUploading}
                                disabled={isLocked}
                            />
                        </CardContent>
                    </Card>

                    <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center justify-end">
                        {isLabelAutoprintEnabled && (
                            <Alert className="flex-1 sm:max-w-64 py-2">
                                <HugeiconsIcon icon={InformationCircleIcon} className="size-4"/>
                                <AlertTitle>Label Autoprint is on</AlertTitle>
                            </Alert>
                        )}
                        <Button type="submit" disabled={isLocked || isImageUploading} className="gap-2 sm:min-w-40">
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
                                    Register Asset
                                </>
                            )}
                        </Button>
                    </div>
                </fieldset>
            </form>

            <Dialog
                open={duplicateAsset !== null}
                // Only the buttons close this dialog, so a choice is always made.
                onOpenChange={() => undefined}
            >
                <DialogContent className="sm:max-w-xl" showCloseButton={false}>
                    <DialogHeader>
                        <DialogTitle>Asset already exists</DialogTitle>
                        <DialogDescription>
                            An asset with this serial number is already registered. If you are certain this is
                            expected, continue anyway.
                        </DialogDescription>
                    </DialogHeader>
                    {duplicateAsset && (
                        <div className="space-y-2 rounded border border-border bg-muted/40 p-3 text-sm">
                            <div className="flex items-center justify-between gap-4">
                                <span className="text-muted-foreground">Asset ID</span>
                                <Link href={`/asset/${encodeURIComponent(duplicateAsset.id)}`}
                                      className="font-mono text-primary underline-offset-4 hover:underline">
                                    #{duplicateAsset.id}
                                </Link>
                            </div>
                            <div className="flex items-center justify-between gap-4">
                                <span className="text-muted-foreground">Name</span>
                                <span className="text-right">
                                    {[duplicateAsset.type, duplicateAsset.name].filter(Boolean).join(' · ') || '—'}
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
                                if (!duplicateAsset) return;
                                continueWithSerial(scanSerial);
                                setDuplicateAsset(null);
                            }}
                        >
                            Continue anyway
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog
                open={createdAsset !== null}
                onOpenChange={(open) => {
                    if (!open) handleCreateAnother();
                }}
            >
                <DialogContent
                    className="sm:max-w-xl"
                    finalFocus={() => {
                        if (!shouldFocusSerialAfterSuccessCloseRef.current) return null;
                        shouldFocusSerialAfterSuccessCloseRef.current = false;
                        return serialInputRef.current;
                    }}
                >
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-primary">
                            <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-5"/>
                            Asset {createdAsset ? '#' + createdAsset.id : ''} Registered
                        </DialogTitle>
                        <DialogDescription>
                            What would you like to do next?
                        </DialogDescription>
                        <p className="flex items-center gap-1.5 text-sm" data-testid="created-location">
                            <HugeiconsIcon icon={Location08Icon} className="size-4 shrink-0 text-muted-foreground"/>
                            {createdAssetLocation ? (
                                <span>
                                    Recorded to <strong>{getLocationTitle(createdAssetLocation)}</strong>
                                </span>
                            ) : (
                                <span className="text-muted-foreground">No location recorded yet.</span>
                            )}
                        </p>
                    </DialogHeader>
                    <div className="flex flex-wrap items-center gap-2">
                        <ButtonGroup>
                            <ButtonGroupText render={<Label/>} className="border-input">
                                {isPrinting ? (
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
                                className="px-3"
                            >
                                1x
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => handlePrintCreatedLabel(2)}
                                disabled={isPrinting || !isConnected}
                                className="px-3"
                            >
                                2x
                            </Button>
                        </ButtonGroup>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setIsLocationDialogOpen(true)}
                            disabled={!createdAsset}
                        >
                            <HugeiconsIcon icon={Location08Icon}/>
                            {createdAssetLocation ? 'Change Location' : 'Set Location'}
                        </Button>
                        {createdAsset && (
                            <Button
                                variant="outline"
                                nativeButton={false}
                                render={<Link href={`/asset/${encodeURIComponent(createdAsset.id)}`}/>}
                            >
                                <HugeiconsIcon icon={PackageIcon}/>
                                Open Asset
                            </Button>
                        )}
                    </div>
                    <DialogFooter>
                        <Button type="button" onClick={handleCreateAnother} className="gap-1">
                            <HugeiconsIcon icon={Add01Icon} className="size-3.5"/>
                            Add Another
                        </Button>
                        <Button type="button" variant="secondary" onClick={() => router.push('/assets')}>
                            <HugeiconsIcon icon={PackageIcon} className="size-3.5"/>
                            Assets List
                        </Button>
                    </DialogFooter>
                    {createdAsset && <ChangeAssetLocationDialog
                        assetId={createdAsset.id}
                        currentLocation={createdAssetLocation}
                        open={isLocationDialogOpen}
                        onOpenChange={setIsLocationDialogOpen}
                        onLocationChanged={(location) => {
                            setCreatedAssetLocation({id: location.id, name: location.name});
                            // Where it was moved to is where the next one probably goes.
                            setLastLocation(location);
                        }}
                    />}
                </DialogContent>
            </Dialog>
        </div>
    );
}
