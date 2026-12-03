import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import typescript from 'typescript';

const require = createRequire(import.meta.url);
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const source = await readFile(new URL('./app-db-badge.tsx', import.meta.url), 'utf8');
const compiled = typescript.transpileModule(source, {
    compilerOptions: {
        esModuleInterop: true,
        jsx: typescript.JsxEmit.ReactJSX,
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020,
    },
}).outputText;

function loadBadge(env) {
    const componentModule = {exports: {}};
    new Function('require', 'module', 'exports', compiled)(
        (specifier) => {
            if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
            if (specifier === '@/components/ui/badge') {
                return {Badge: ({children, className}) => React.createElement('span', {className}, children)};
            }
            if (specifier === '@hugeicons/react') return {HugeiconsIcon: () => null};
            if (specifier === '@hugeicons/core-free-icons') return {AlertDiamondIcon: {}};
            if (specifier === '@/lib/utils') return {cn: (...classes) => classes.filter(Boolean).join(' ')};
            if (specifier === '@/lib/env') return {__esModule: true, default: env};
            throw new Error(`Unexpected dependency: ${specifier}`);
        },
        componentModule,
        componentModule.exports,
    );
    return componentModule.exports;
}

const renderBadge = (env) => renderToStaticMarkup(React.createElement(loadBadge(env).AppDbBadge));

test('recognises the production Directus URL however it is written', () => {
    const {isProductionDirectus} = loadBadge({});

    for (const url of [
        'https://cms.mobilephonemuseum.com',
        'https://cms.mobilephonemuseum.com/',
        'https://CMS.MobilePhoneMuseum.com',
        'https://cms.mobilephonemuseum.com/graphql',
        'https://cms.mobilephonemuseum.com:443/',
    ]) {
        assert.equal(isProductionDirectus(url), true, url);
    }
    for (const url of [
        'http://cms.mobilephonemuseum.com',
        'https://staging-cms.mobilephonemuseum.com',
        'https://cms.mobilephonemuseum.com.example.com',
        'http://localhost:8055',
        'not a url',
        '',
    ]) {
        assert.equal(isProductionDirectus(url), false, url);
    }
});

test('warns about the production database outside production', () => {
    assert.match(renderBadge({
        isProduction: false,
        appDirectusUrl: 'https://cms.mobilephonemuseum.com/'
    }), /PRODUCTION DB!/);
    assert.equal(renderBadge({isProduction: false, appDirectusUrl: 'http://localhost:8055'}), '');
    assert.equal(renderBadge({isProduction: false, appDirectusUrl: 'not a url'}), '');
});

test('never shows the warning in production', () => {
    assert.equal(renderBadge({isProduction: true, appDirectusUrl: 'https://cms.mobilephonemuseum.com'}), '');
});
