'use client';

import * as React from 'react';
import {useQuery} from '@apollo/client/react';
import {HugeiconsIcon} from '@hugeicons/react';
import {FlipPhoneIcon} from '@hugeicons/core-free-icons';
import {EntityCombobox} from '@/components/entity-combobox';
import {product_slug, shortUrlHost} from '@/lib/location-slug';
import {buildProductFilter} from '@/app/products/product-filter';
import {type ProductSelectItem, SEARCH_PRODUCTS_FOR_ASSET} from '@/app/assets/queries';
import {getProductTitle} from '@/components/products/product-summary-card';

interface ProductSelectProps {
    selectedProduct: ProductSelectItem | null;
    onChange: (product: ProductSelectItem | null) => void;
    disabled?: boolean;
    error?: string;
}

function useProductSearch(term: string, isOpen: boolean) {
    const filter = React.useMemo(() => buildProductFilter(term, 'all', shortUrlHost), [term]);
    const {data, loading} = useQuery(SEARCH_PRODUCTS_FOR_ASSET, {
        variables: {filter, limit: 20},
        skip: !isOpen && !term,
    });
    return {items: loading ? [] : (data?.product ?? []) as ProductSelectItem[], loading};
}

/**
 * Searches existing Products (by ID, URI, IMEI, model or brand, as on the Products list) so an asset
 * can be linked to one. Products are registered separately, so there is no "create new" option.
 */
export function ProductSelect({selectedProduct, onChange, disabled = false, error}: ProductSelectProps) {
    return (
        <EntityCombobox
            selected={selectedProduct}
            onChange={onChange}
            useSearch={useProductSearch}
            getId={(product) => product.id}
            getLabel={getProductTitle}
            renderSelected={(product) => (
                <>
                    <span className="wrap-anywhere font-medium text-foreground">{getProductTitle(product)}</span>
                    <p className="wrap-anywhere text-xs text-muted-foreground font-mono">
                        {product_slug}{product.id}
                        {product.imei ? ` · ${product.imei}` : ''}
                    </p>
                </>
            )}
            renderItem={(product) => (
                <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                        <HugeiconsIcon icon={FlipPhoneIcon} className="shrink-0 text-muted-foreground"/>
                        <span className="min-w-0 font-medium">{getProductTitle(product)}</span>
                    </span>
                    <span className="min-w-0 wrap-anywhere text-right font-mono text-xs text-muted-foreground">
                        #{product.id}{product.imei ? ` · ${product.imei}` : ''}
                    </span>
                </div>
            )}
            placeholder="Search by ID, URI, IMEI, model or brand..."
            searchLabel="Search products"
            noun="products"
            disabled={disabled}
            error={error}
        />
    );
}
