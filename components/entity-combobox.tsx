'use client';

import * as React from 'react';
import {HugeiconsIcon} from '@hugeicons/react';
import {Add01Icon, Cancel01Icon, Search01Icon} from '@hugeicons/core-free-icons';
import {Button} from '@/components/ui/button';
import {
    Combobox,
    ComboboxContent,
    ComboboxEmpty,
    ComboboxInput,
    ComboboxItem,
    ComboboxList,
} from '@/components/ui/combobox';
import {FieldError} from '@/components/ui/field';
import {InputGroupAddon, InputGroupButton} from '@/components/ui/input-group';
import {Separator} from '@/components/ui/separator';
import {useDebouncedValue} from '@/hooks/use-debounced-value';

export interface EntityComboboxProps<T> {
    selected: T | null;
    onChange: (item: T | null) => void;
    /** Called on every render, so it may use hooks. Return no items while loading. */
    useSearch: (term: string, isOpen: boolean) => { items: T[]; loading: boolean };
    getId: (item: T) => string;
    /** Plain-text label of an item, used by the input and for accessible names. */
    getLabel: (item: T) => string;
    /** The contents of each result row. */
    renderItem: (item: T) => React.ReactNode;
    /** The contents of the card shown once something is selected. */
    renderSelected: (item: T) => React.ReactNode;
    placeholder: string;
    /** Accessible name of the search input, e.g. "Search locations". */
    searchLabel: string;
    /** Plural noun used in the loading and empty states, e.g. "locations". */
    noun: string;
    /** When given, a button with this label empties the selection without reopening the search. */
    removeLabel?: string;
    /**
     * Turns the typed text into an item when Enter is pressed (e.g. a scanned link). Return null to ignore the
     * text, or throw to show the message under the field. Enter never submits the surrounding form when set.
     */
    resolveTerm?: (term: string) => Promise<T | null>;
    /**
     * Lets the user register a new item when the search comes up empty. Adds a button beside the input and
     * a create row in the popup; `onCreate` receives the search text typed so far.
     */
    create?: { label: string; onCreate: (term: string) => void };
    disabled?: boolean;
    error?: string;
}

/**
 * Searches on the server as you type and collapses to a card once an item is picked. Built on the shadcn Combobox,
 * which handles the popup, keyboard navigation and accessibility; callers supply the search and how items look.
 */
export function EntityCombobox<T>({
                                      selected,
                                      onChange,
                                      useSearch,
                                      getId,
                                      getLabel,
                                      renderItem,
                                      renderSelected,
                                      placeholder,
                                      searchLabel,
                                      noun,
                                      removeLabel,
                                      resolveTerm,
                                      create,
                                      disabled = false,
                                      error,
                                  }: EntityComboboxProps<T>) {
    const [term, setTerm] = React.useState('');
    const [open, setOpen] = React.useState(false);
    const [resolveError, setResolveError] = React.useState<string | null>(null);
    const [isResolving, setIsResolving] = React.useState(false);
    // Set by Change, so the search that replaces the card takes focus.
    const inputRef = React.useRef<HTMLInputElement>(null);
    const refocusAfterChange = React.useRef(false);
    React.useEffect(() => {
        if (selected || !refocusAfterChange.current) return;
        refocusAfterChange.current = false;
        inputRef.current?.focus();
    }, [selected]);
    const debouncedTerm = useDebouncedValue(term);
    const {items, loading} = useSearch(debouncedTerm, open);

    const pick = (item: T) => {
        onChange(item);
        setTerm('');
        setOpen(false);
        setResolveError(null);
    };

    const singular = noun.replace(/s$/, '');
    const startCreate = () => {
        setOpen(false);
        create?.onCreate(term.trim());
    };

    const handleKeyDown = async (event: React.KeyboardEvent<HTMLInputElement>) => {
        if (!resolveTerm || event.key !== 'Enter') return;
        event.preventDefault();
        const text = term.trim();
        if (!text || isResolving) return;

        setIsResolving(true);
        try {
            const item = await resolveTerm(text);
            if (item) pick(item);
        } catch (err: unknown) {
            setResolveError(err instanceof Error ? err.message : `Could not find that ${noun.replace(/s$/, '')}.`);
        } finally {
            setIsResolving(false);
        }
    };

    const shownError = error ?? resolveError ?? undefined;

    return (
        <div className="flex w-full flex-col gap-2">
            {selected ? (
                <div
                    className="flex items-center justify-between gap-2 rounded border border-border bg-card p-3 shadow-xs">
                    <div className="min-w-0">{renderSelected(selected)}</div>
                    {!disabled && (
                        <div className="flex shrink-0 items-center gap-1">
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                    refocusAfterChange.current = true;
                                    onChange(null);
                                    setOpen(true);
                                }}
                            >
                                Change
                            </Button>
                            {removeLabel && (
                                <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
                                    {removeLabel}
                                </Button>
                            )}
                        </div>
                    )}
                </div>
            ) : (
                <Combobox
                    items={items}
                    // The selection lives in the card above; the input only ever holds the search text.
                    value={null}
                    onValueChange={(item: T | null) => {
                        if (item) pick(item);
                    }}
                    inputValue={term}
                    onInputValueChange={(text, details) => {
                        // Closing the popup (blur, Escape, picking) resets the text to the empty selection, which
                        // would wipe a half-typed or scanned code on a stray click. Only typing changes the term.
                        if (details.reason !== 'input-change') return;
                        setTerm(text);
                        setResolveError(null);
                    }}
                    open={open}
                    onOpenChange={setOpen}
                    // The server has already filtered the results.
                    filter={null}
                    itemToStringLabel={getLabel}
                    isItemEqualToValue={(a: T, b: T) => getId(a) === getId(b)}
                    disabled={disabled}
                >
                    <div className="flex items-center gap-2">
                        <div className="min-w-0 flex-1">
                            <ComboboxInput
                                placeholder={placeholder}
                                aria-label={searchLabel}
                                aria-invalid={!!shownError}
                                showTrigger={false}
                                disabled={disabled}
                                ref={inputRef}
                                onKeyDown={resolveTerm ? (event) => void handleKeyDown(event) : undefined}
                            >
                                <InputGroupAddon align="inline-start">
                                    <HugeiconsIcon icon={Search01Icon}/>
                                </InputGroupAddon>
                                {term !== '' && (
                                    <InputGroupAddon align="inline-end">
                                        <InputGroupButton
                                            size="icon-xs"
                                            aria-label={`Clear ${noun} search`}
                                            onClick={() => {
                                                setTerm('');
                                                setResolveError(null);
                                            }}
                                        >
                                            <HugeiconsIcon icon={Cancel01Icon}/>
                                        </InputGroupButton>
                                    </InputGroupAddon>
                                )}
                            </ComboboxInput>
                        </div>
                        {create && (
                            <Button type="button" variant="outline" onClick={startCreate} disabled={disabled}>
                                <HugeiconsIcon icon={Add01Icon} data-icon="inline-start"/>
                                {create.label}
                            </Button>
                        )}
                    </div>
                    <ComboboxContent>
                        <ComboboxEmpty>
                            <span className="flex flex-col items-center gap-2">
                                {loading ? `Searching ${noun}...` : `No ${noun} found${term ? ` for "${term}"` : ''}.`}
                                {create && !loading && (
                                    <Button type="button" variant="outline" size="sm" onClick={startCreate}>
                                        <HugeiconsIcon icon={Add01Icon} data-icon="inline-start"/>
                                        Create &quot;{term.trim() || create.label}&quot;
                                    </Button>
                                )}
                            </span>
                        </ComboboxEmpty>
                        <ComboboxList>
                            {(item: T) => (
                                <ComboboxItem key={getId(item)} value={item}>
                                    {renderItem(item)}
                                </ComboboxItem>
                            )}
                        </ComboboxList>
                        {create && !loading && items.length > 0 && (
                            <>
                                <Separator/>
                                <Button type="button" variant="ghost" size="sm" className="w-full text-primary"
                                        onClick={startCreate}>
                                    <HugeiconsIcon icon={Add01Icon} data-icon="inline-start"/>
                                    Don&apos;t see the {singular}? Create new
                                </Button>
                            </>
                        )}
                    </ComboboxContent>
                </Combobox>
            )}

            {shownError && <FieldError>{shownError}</FieldError>}
        </div>
    );
}
