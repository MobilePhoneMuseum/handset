import assert from "node:assert/strict";
import {describe, it} from "node:test";

let importCount = 0;

async function captureAuthRequests({appUrl, browserOrigin}) {
    const previousAppUrl = process.env.NEXT_PUBLIC_APP_URL;
    const previousFetch = globalThis.fetch;
    const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
    const requests = [];

    try {
        if (appUrl === undefined) {
            delete process.env.NEXT_PUBLIC_APP_URL;
        } else {
            process.env.NEXT_PUBLIC_APP_URL = appUrl;
        }

        if (browserOrigin) {
            Object.defineProperty(globalThis, "window", {
                configurable: true,
                value: {location: {origin: browserOrigin}},
            });
        } else {
            delete globalThis.window;
        }

        globalThis.fetch = async (input, init) => {
            requests.push({url: String(input), method: init?.method ?? "GET"});
            return new Response(JSON.stringify({user: {}, session: {}, token: ""}), {
                headers: {"content-type": "application/json"},
            });
        };

        const {authClient} = await import(`./auth-client.ts?test=${importCount++}`);
        if (browserOrigin) {
            await authClient.signIn.credentials({email: "test@example.invalid", password: "not-a-real-password"});
            await authClient.getSession();
            await authClient.signOut();
        } else {
            await authClient.getSession();
        }

        return requests;
    } finally {
        globalThis.fetch = previousFetch;
        if (previousWindow) {
            Object.defineProperty(globalThis, "window", previousWindow);
        } else {
            delete globalThis.window;
        }
        if (previousAppUrl === undefined) {
            delete process.env.NEXT_PUBLIC_APP_URL;
        } else {
            process.env.NEXT_PUBLIC_APP_URL = previousAppUrl;
        }
    }
}

describe("Better Auth client request origin", () => {
    it("uses the browser origin for credentials, session, and sign-out requests", async () => {
        const requests = await captureAuthRequests({
            appUrl: "http://localhost:8787",
            browserOrigin: "http://localhost:3000",
        });

        assert.deepEqual(requests, [
            {url: "http://localhost:3000/api/auth/sign-in/credentials", method: "POST"},
            {url: "http://localhost:3000/api/auth/get-session", method: "GET"},
            {url: "http://localhost:3000/api/auth/sign-out", method: "POST"},
        ]);
    });

    it("uses the production browser origin instead of a stale configured URL", async () => {
        const requests = await captureAuthRequests({
            appUrl: "https://wrong.example.com",
            browserOrigin: "https://handset.example.com",
        });

        assert.deepEqual(requests.map(({url}) => new URL(url).origin), [
            "https://handset.example.com",
            "https://handset.example.com",
            "https://handset.example.com",
        ]);
    });

    it("falls back to the configured app URL during server rendering", async () => {
        const requests = await captureAuthRequests({appUrl: "http://localhost:3000"});

        assert.deepEqual(requests, [
            {url: "http://localhost:3000/api/auth/get-session", method: "GET"},
        ]);
    });
});