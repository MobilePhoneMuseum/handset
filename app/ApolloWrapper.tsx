"use client";

import {ApolloClient, ApolloNextAppProvider, InMemoryCache} from "@apollo/client-integration-nextjs";
import {HttpLink} from "@apollo/client";
import {setContext} from "@apollo/client/link/context";
import {getAccessToken} from "@/lib/auth/access-token";
import {getDirectusApiUrl} from "@/lib/directus-url";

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

    return new ApolloClient({
        cache: new InMemoryCache(),
        link: authLink.concat(httpLink),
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
