import assert from "node:assert/strict";
import {describe, it} from "node:test";
import {isValidProviderName, safeCallbackPath, selectSsoProviders, ssoErrorMessage} from "./sso.ts";

describe("SSO provider selection", () => {
    it("keeps cookie-mode SSO providers and drops Studio's session-mode ones", () => {
        const all = [
            {name: "local", driver: "local"},
            {name: "google", driver: "openid", label: "Google"},
            {name: "handsetgoogle", driver: "openid", label: "Google"},
            {name: "github", driver: "oauth2"},
            {name: "ldap", driver: "ldap"},
        ];
        const sessionOnly = [
            {name: "local", driver: "local"},
            {name: "google", driver: "openid", label: "Google"},
            {name: "ldap", driver: "ldap"},
        ];
        assert.deepEqual(selectSsoProviders(all, sessionOnly), [
            {name: "handsetgoogle", label: "Google"},
            {name: "github", label: "github"},
        ]);
    });

    it("returns nothing when every provider is session-mode", () => {
        const providers = [{name: "google", driver: "openid"}];
        assert.deepEqual(selectSsoProviders(providers, providers), []);
    });
});

describe("SSO provider names", () => {
    it("accepts Directus provider names", () => {
        assert.equal(isValidProviderName("handset_google-2"), true);
    });

    it("rejects anything that could change the login URL", () => {
        for (const name of ["", "../admin", "google?redirect=x", "a/b", "x".repeat(65)]) {
            assert.equal(isValidProviderName(name), false, name);
        }
    });
});

describe("SSO callback path", () => {
    it("keeps relative paths", () => {
        assert.equal(safeCallbackPath("/products?q=nokia"), "/products?q=nokia");
    });

    it("falls back to the home page for missing or off-site paths", () => {
        for (const path of [undefined, null, "", "products", "//evil.example", "/\\evil.example", "https://evil.example"]) {
            assert.equal(safeCallbackPath(path), "/", String(path));
        }
    });
});

describe("SSO error messages", () => {
    it("is empty without a reason", () => {
        assert.equal(ssoErrorMessage(undefined), "");
    });

    it("explains known Directus reasons", () => {
        assert.match(ssoErrorMessage("INVALID_CREDENTIALS"), /No Directus user/);
    });

    it("has a generic message for unknown reasons", () => {
        assert.equal(ssoErrorMessage("UNKNOWN_EXCEPTION"), "Single sign-on failed; please try again.");
    });
});
