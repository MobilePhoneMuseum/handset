'use client';

import * as React from 'react';
import {useQuery} from '@apollo/client/react';
import {HugeiconsIcon} from '@hugeicons/react';
import {Cancel01Icon, FlipPhoneIcon, Loading03Icon, Search01Icon} from '@hugeicons/core-free-icons';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {FieldError} from '@/components/ui/field';
import {cn} from '@/lib/utils';
import {product_slug, shortUrlHost} from '@/lib/location-slug';
import {buildProductFilter} from '@/app/products/product-filter';
import {type ProductSelectItem, SEARCH_PRODUCTS_FOR_ASSET} from '@/app/assets/queries';
import {getLinkedProductTitle} from '@/components/assets/asset-summary-card';

interface ProductSelectProps {
    selectedProduct: ProductSelectItem | null;
    onChange: (product: ProductSelectItem | null) => void;
    disabled?: boolean;
    error?: string;
}

/**
 * Searches existing Products (by ID, URI, IMEI, model or brand, as on the Products list) so an asset
 * can be linked to one. Products are registered separately, so there is no "create new" option.
 */
export function ProductSelect({selectedProduct, onChange, disabled = false, error}: ProductSelectProps) {
    const [searchTerm, setSearchTerm] = React.useState('');
    const [debouncedSearch, setDebouncedSearch] = React.useState('');
    const [isOpen, setIsOpen] = React.useState(false);
    const dropdownRef = React.useRef<HTMLDivElement>(null);

    React.useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(searchTerm);
        }, 300);
        return () => clearTimeout(timer);
    }, [searchTerm]);

    // Close dropdown on click outside
    React.useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const filter = React.useMemo(
        () => buildProductFilter(debouncedSearch, 'all', shortUrlHost),
        [debouncedSearch],
    );
    const {data, loading} = useQuery(SEARCH_PRODUCTS_FOR_ASSET, {
        variables: {filter, limit: 20},
        skip: !isOpen && !debouncedSearch,
    });
    const products = (data?.product ?? []) as ProductSelectItem[];

    const handleSelect = (product: ProductSelectItem) => {
        onChange(product);
        setIsOpen(false);
        setSearchTerm('');
    };

    return (
        <div className={cn('relative w-full space-y-2', isOpen ? 'z-50' : 'z-auto')} ref={dropdownRef}>
            {selectedProduct ? (
                <div
                    className="flex items-center justify-between gap-2 rounded border border-border bg-card p-3 shadow-xs">
                    <div className="min-w-0">
                        <span
                            className="wrap-anywhere font-medium text-foreground">{getLinkedProductTitle(selectedProduct)}</span>
                        <p className="wrap-anywhere text-xs text-muted-foreground font-mono">
                            {product_slug}{selectedProduct.id}
                            {selectedProduct.imei ? ` · ${selectedProduct.imei}` : ''}
                        </p>
                    </div>
                    {!disabled && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="shrink-0"
                            onClick={() => {
                                onChange(null);
                                setIsOpen(true);
                            }}
                        >
                            Change
                        </Button>
                    )}
                </div>
            ) : (
                <div className="relative">
                    <div className="relative flex items-center">
                        <HugeiconsIcon
                            icon={Search01Icon}
                            className="pointer-events-none absolute left-3 size-4 text-muted-foreground"
                        />
                        <Input
                            placeholder="Search by ID, URI, IMEI, model or brand..."
                            aria-label="Search products"
                            value={searchTerm}
                            onChange={(e) => {
                                setSearchTerm(e.target.value);
                                setIsOpen(true);
                            }}
                            onFocus={() => setIsOpen(true)}
                            disabled={disabled}
                            className="h-10 pl-9 pr-10"
                            aria-invalid={!!error}
                        />
                        {searchTerm && (
                            <div className="absolute right-1 flex items-center">
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-xs"
                                    aria-label="Clear product search"
                                    onClick={() => setSearchTerm('')}
                                >
                                    <HugeiconsIcon icon={Cancel01Icon} className="size-3.5"/>
                                </Button>
                            </div>
                        )}
                    </div>

                    {isOpen && (
                        <div
                            className="absolute top-full left-0 z-50 mt-1 max-h-60 w-full overflow-y-auto rounded border border-border bg-popover p-1 shadow-lg">
                            {loading ? (
                                <div className="flex items-center justify-center p-4 text-xs text-muted-foreground">
                                    <HugeiconsIcon icon={Loading03Icon} className="mr-2 size-4 animate-spin"/>
                                    Searching products...
                                </div>
                            ) : products.length > 0 ? (
                                <div className="space-y-0.5">
                                    {products.map((product) => (
                                        <button
                                            key={product.id}
                                            type="button"
                                            onClick={() => handleSelect(product)}
                                            className="flex w-full items-center justify-between gap-2 rounded px-2.5 py-2 text-left text-xs transition-colors hover:bg-accent hover:text-accent-foreground pointer-coarse:min-h-11 pointer-coarse:text-sm"
                                        >
                                            <div className="flex min-w-0 items-center gap-2">
                                                <HugeiconsIcon icon={FlipPhoneIcon}
                                                               className="size-3.5 shrink-0 text-muted-foreground"/>
                                                <span
                                                    className="min-w-0 font-medium">{getLinkedProductTitle(product)}</span>
                                            </div>
                                            <span
                                                className="min-w-0 wrap-anywhere text-right font-mono text-[10px] text-muted-foreground">
                                                #{product.id}{product.imei ? ` · ${product.imei}` : ''}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            ) : (
                                <p className="p-4 text-center text-xs text-muted-foreground">
                                    No products found{searchTerm ? ` for "${searchTerm}"` : ''}.
                                </p>
                            )}
                        </div>
                    )}
                </div>
            )}

            {error && <FieldError>{error}</FieldError>}
        </div>
    );
}
