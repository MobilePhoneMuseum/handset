/**
 * A stand-in for EntityCombobox, which wraps the Base UI combobox (portalled popup, keyboard handling) and so can't
 * be rendered by these transpile-and-mock tests. It honours the same props, so the pickers built on it can be tested
 * for what they ask it to do: which query they run, how rows are drawn, and what they do on create or scan.
 */
export function createFakeEntityCombobox(React) {
    return function FakeEntityCombobox({
                                           selected, onChange, useSearch, getId, renderItem, renderSelected,
                                           placeholder, searchLabel, noun, removeLabel, resolveTerm, create,
                                           disabled, error,
                                       }) {
        const [term, setTerm] = React.useState('');
        const [open, setOpen] = React.useState(false);
        const [resolveError, setResolveError] = React.useState(null);
        const {items, loading} = useSearch(term, open);
        const shownError = error ?? resolveError;

        return React.createElement('div', null,
            selected
                ? React.createElement('div', null,
                    renderSelected(selected),
                    !disabled && React.createElement('button', {onClick: () => onChange(null)}, 'Change'),
                    !disabled && removeLabel && React.createElement('button', {onClick: () => onChange(null)}, removeLabel))
                : React.createElement('div', null,
                    React.createElement('input', {
                        placeholder,
                        'aria-label': searchLabel,
                        value: term,
                        onFocus: () => setOpen(true),
                        onChange: (event) => {
                            setTerm(event.target.value);
                            setResolveError(null);
                        },
                        onKeyDown: resolveTerm && (async (event) => {
                            if (event.key !== 'Enter') return;
                            event.preventDefault();
                            try {
                                const item = await resolveTerm(term.trim());
                                if (item) onChange(item);
                            } catch (err) {
                                setResolveError(err.message);
                            }
                        }),
                    }),
                    create && React.createElement('button', {
                        type: 'button',
                        disabled,
                        onClick: () => create.onCreate(term.trim()),
                    }, create.label),
                    open && (loading
                        ? React.createElement('p', null, `Searching ${noun}...`)
                        : items.length === 0
                            ? React.createElement('p', null, `No ${noun} found.`)
                            : items.map((item) => React.createElement('button', {
                                key: getId(item),
                                onClick: () => onChange(item),
                            }, renderItem(item))))),
            shownError && React.createElement('div', {role: 'alert'}, shownError));
    };
}
