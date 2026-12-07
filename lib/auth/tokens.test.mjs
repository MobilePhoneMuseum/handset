import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {afterEach, describe, it} from "node:test";
import typescript from "typescript";

const source = await readFile(new URL("./tokens.ts", import.meta.url), "utf8");
const compiled = typescript.transpileModule(source, {
    compilerOptions: {
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020,
    },
}).outputText;

const loadedModule = {exports: {}};
new Function("require", "module", "exports", compiled)(
    (specifier) => {
        if (specifier === "better-auth/crypto") return {
            symmetricDecrypt() {
            }, symmetricEncrypt() {
            }
        };
        if (specifier === "@/lib/directus-url") return {getDirectusApiUrl: (path = "") => `https://directus.test${path}`};
        throw new Error(`Unexpected dependency: ${specifier}`);
    },
    loadedModule,
    loadedModule.exports,
);
const {revokeDirectusRefreshToken} = loadedModule.exports;

const tokens = {accessToken: "access", refreshToken: "refresh-123", expiresAt: Date.now() + 60_000};
const originalFetch = globalThis.fetch;

afterEach(() => {
    globalThis.fetch = originalFetch;
});

describe("revokeDirectusRefreshToken", () => {
    it("posts the refresh token to Directus /auth/logout", async () => {
        const requests = [];
        globalThis.fetch = async (input, init) => {
            requests.push({url: String(input), init});
            return new Response(null, {status: 204});
        };

        await revokeDirectusRefreshToken(tokens);

        assert.equal(requests.length, 1);
        const [{url, init}] = requests;
        assert.equal(url, "https://directus.test/auth/logout");
        assert.equal(init.method, "POST");
        assert.equal(init.cache, "no-store");
        assert.deepEqual(JSON.parse(init.body), {refresh_token: "refresh-123", mode: "json"});
    });

    it("never throws when Directus is unreachable or rejects the token", async () => {
        globalThis.fetch = async () => {
            throw new TypeError("fetch failed");
        };
        await assert.doesNotReject(revokeDirectusRefreshToken(tokens));

        globalThis.fetch = async () => new Response("{}", {status: 401});
        await assert.doesNotReject(revokeDirectusRefreshToken(tokens));
    });
});
