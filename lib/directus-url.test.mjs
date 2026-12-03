import assert from "node:assert/strict";
import {describe, it} from "node:test";
import {getDirectusApiUrl, selectDirectusApiUrl} from "./directus-url.ts";

describe("Directus URL selection", () => {
    it("uses the internal URL on the server", () => {
        assert.equal(
            selectDirectusApiUrl(true, "http://directus:8055", "http://localhost:8055"),
            "http://directus:8055"
        );
    });

    it("keeps browser requests on the public URL", () => {
        assert.equal(
            selectDirectusApiUrl(false, "http://directus:8055", "http://localhost:8055"),
            "http://localhost:8055"
        );
    });

    it("uses the public URL in the browser runtime", () => {
        const oldInternalUrl = process.env.DIRECTUS_INTERNAL_API;
        const oldPublicUrl = process.env.NEXT_PUBLIC_DIRECTUS_API;
        const oldWindowDescriptor = Object.getOwnPropertyDescriptor(globalThis, "window");

        try {
            process.env.DIRECTUS_INTERNAL_API = "http://directus:8055";
            process.env.NEXT_PUBLIC_DIRECTUS_API = "http://localhost:8055";
            Object.defineProperty(globalThis, "window", {configurable: true, value: {}});

            assert.equal(getDirectusApiUrl("/graphql"), "http://localhost:8055/graphql");
        } finally {
            if (oldWindowDescriptor) {
                Object.defineProperty(globalThis, "window", oldWindowDescriptor);
            } else {
                delete globalThis.window;
            }
            if (oldInternalUrl === undefined) {
                delete process.env.DIRECTUS_INTERNAL_API;
            } else {
                process.env.DIRECTUS_INTERNAL_API = oldInternalUrl;
            }
            if (oldPublicUrl === undefined) {
                delete process.env.NEXT_PUBLIC_DIRECTUS_API;
            } else {
                process.env.NEXT_PUBLIC_DIRECTUS_API = oldPublicUrl;
            }
        }
    });

    it("falls back to the public URL for server requests outside Compose", () => {
        assert.equal(
            selectDirectusApiUrl(true, undefined, "https://cms.example.com"),
            "https://cms.example.com"
        );
    });

    it("uses the selected server URL for GraphQL, login, and refresh paths", () => {
        const oldInternalUrl = process.env.DIRECTUS_INTERNAL_API;
        const oldPublicUrl = process.env.NEXT_PUBLIC_DIRECTUS_API;

        try {
            process.env.DIRECTUS_INTERNAL_API = "http://directus:8055";
            process.env.NEXT_PUBLIC_DIRECTUS_API = "http://localhost:8055";

            assert.equal(getDirectusApiUrl("/graphql"), "http://directus:8055/graphql");
            assert.equal(getDirectusApiUrl("/auth/login"), "http://directus:8055/auth/login");
            assert.equal(getDirectusApiUrl("/auth/refresh"), "http://directus:8055/auth/refresh");
        } finally {
            if (oldInternalUrl === undefined) {
                delete process.env.DIRECTUS_INTERNAL_API;
            } else {
                process.env.DIRECTUS_INTERNAL_API = oldInternalUrl;
            }
            if (oldPublicUrl === undefined) {
                delete process.env.NEXT_PUBLIC_DIRECTUS_API;
            } else {
                process.env.NEXT_PUBLIC_DIRECTUS_API = oldPublicUrl;
            }
        }
    });
});