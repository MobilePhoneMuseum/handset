"use client";

import {ApolloClient, ApolloNextAppProvider, InMemoryCache} from "@apollo/client-integration-nextjs";
import {HttpLink} from "@apollo/client";
import {setContext} from "@apollo/client/link/context";
import {ErrorLink} from "@apollo/client/link/error";
import {getAccessToken, hasSessionEnded} from "@/lib/auth/access-token";
import {loginPath} from "@/lib/auth/redirect";
import {isPermissionError} from "@/lib/product-location-errors";
import {getDirectusApiUrl} from "@/lib/directus-url";

let redirectingToLogin = false;

// Directus answers an expired or missing token with permission errors, so check whether the session itself has ended
// before sending the user to log in again; otherwise the page shows the error as usual.
async function redirectIfSessionEnded() {
    if (redirectingToLogin || !(await hasSessionEnded())) return;
    redirectingToLogin = true;
    window.location.assign(loginPath(window.location.pathname + window.location.search, "expired"));
}

function makeClient() {
    const httpLink = new HttpLink({
        uri: getDirectusApiUrl("/graphql")
    });

    const authLink = setContext(async (_, {headers = {}}) => {
        const accessToken = await getAccessToken();

        return {
            headers: {
                ...headers,
                ...(accessToken
                    ? {
                        Authorization: `Bearer ${accessToken}`,
                    }
                    : {}),
            },
        };
    });

    const errorLink = new ErrorLink(({error}) => {
        if (typeof window !== "undefined" && (isPermissionError(error) || /token expired|invalid.*credentials/i.test(error.message))) {
            void redirectIfSessionEnded();
        }
    });

    return new ApolloClient({
        cache: new InMemoryCache(),
        link: errorLink.concat(authLink).concat(httpLink),
    });
}

export function ApolloWrapper({
                                  children,
                              }: {
    children: React.ReactNode;
}) {
    return (
        <ApolloNextAppProvider
            makeClient={() => makeClient()}
        >
            {children}
        </ApolloNextAppProvider>
    );
}
