'use client';

import * as React from 'react';
import {
    Combobox,
    ComboboxContent,
    ComboboxEmpty,
    ComboboxInput,
    ComboboxItem,
    ComboboxList,
} from '@/components/ui/combobox';
import {ASSET_TYPE_SUGGESTIONS} from '@/lib/asset-type';

interface AssetTypeComboboxProps {
    id?: string;
    value: string;
    onChange: (value: string) => void;
    disabled?: boolean;
    invalid?: boolean;
}

/**
 * Free-text asset type with suggestions. The typed text is the value; picking a suggestion fills it in,
 * and anything else typed is kept as a custom type.
 */
export function AssetTypeCombobox({id, value, onChange, disabled = false, invalid = false}: AssetTypeComboboxProps) {
    const suggestion = ASSET_TYPE_SUGGESTIONS.find((item) => item === value) ?? null;

    return (
        <Combobox
            items={ASSET_TYPE_SUGGESTIONS}
            value={suggestion}
            onValueChange={(item) => {
                if (item) onChange(item);
            }}
            inputValue={value}
            onInputValueChange={(inputValue, details) => {
                // On close, Base UI resets the text to the selected suggestion, which would wipe a custom type.
                if (details.reason !== 'input-clear') onChange(inputValue);
            }}
            disabled={disabled}
            autoHighlight
        >
            <ComboboxInput
                id={id}
                placeholder="e.g. Power Supply, Packaging"
                disabled={disabled}
                aria-invalid={invalid}
            />
            <ComboboxContent>
                <ComboboxEmpty>
                    {value.trim() ? `"${value.trim()}" will be saved as a new type.` : 'No suggestions.'}
                </ComboboxEmpty>
                <ComboboxList>
                    {(item: string) => (
                        <ComboboxItem key={item} value={item}>
                            {item}
                        </ComboboxItem>
                    )}
                </ComboboxList>
            </ComboboxContent>
        </Combobox>
    );
}
