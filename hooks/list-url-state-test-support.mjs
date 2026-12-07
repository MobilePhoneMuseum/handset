// Loads the real useListUrlState for page tests, with a useSearchParams that, like Next.js, re-renders when
// history.replaceState changes the URL. Call after the test has set up its JSDOM window.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import typescript from 'typescript';

const require = createRequire(import.meta.url);
const React = require('react');

export async function loadListUrlState() {
    const source = await readFile(new URL('./use-list-url-state.ts', import.meta.url), 'utf8');
    const compiled = typescript.transpileModule(source, {
        compilerOptions: {
            esModuleInterop: true,
            module: typescript.ModuleKind.CommonJS,
            target: typescript.ScriptTarget.ES2020,
        },
    }).outputText;
    const listUrlState = await import('../lib/list-url-state.ts');

    const listeners = new Set();
    const replaceState = window.history.replaceState.bind(window.history);
    const calls = [];
    window.history.replaceState = (...args) => {
        calls.push(args[2]);
        replaceState(...args);
        listeners.forEach((listener) => listener());
    };
    const subscribe = (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
    };

    function useSearchParams() {
        const search = React.useSyncExternalStore(subscribe, () => window.location.search);
        return React.useMemo(() => new URLSearchParams(search), [search]);
    }

    const hookModule = {exports: {}};
    new Function('require', 'module', 'exports', compiled)(
        (specifier) => {
            if (specifier === 'react') return React;
            if (specifier === 'next/navigation') return {useSearchParams};
            // Just the hook: the package entry runs useLocation's module code, which patches history.replaceState.
            if (specifier === 'react-use') return {useDebounce: require('react-use/lib/useDebounce').default};
            if (specifier === '@/lib/list-url-state') return listUrlState;
            throw new Error(`Unexpected dependency: ${specifier}`);
        },
        hookModule,
        hookModule.exports,
    );

    return {
        useListUrlState: hookModule.exports.useListUrlState,
        useSearchParams,
        /** URLs passed to history.replaceState, oldest first. */
        replaceCalls: calls,
        /** Moves to `url` without notifying URL readers, e.g. before rendering. */
        setUrl: (url) => replaceState(null, '', url),
    };
}
