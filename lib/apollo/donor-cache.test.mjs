import assert from 'node:assert/strict';
import {ApolloClient, ApolloLink, gql, InMemoryCache, Observable} from '@apollo/client';
import {describe, it} from 'node:test';
import {invalidateDonorCache} from './donor-cache.ts';

const DONORS_QUERY = gql`
    query DonorsForCacheTest($limit: Int!, $page: Int!, $filter: JSON) {
        donor(limit: $limit, page: $page, filter: $filter) {
            id
            name
        }
        donor_aggregated(filter: $filter) {
            count {
                id
            }
        }
    }
`;

const DONOR_COUNT_QUERY = gql`
    query DonorCountForCacheTest($filter: JSON) {
        donor_aggregated(filter: $filter) {
            count {
                id
            }
        }
    }
`;

const BRANDS_QUERY = gql`
    query BrandsForDonorCacheTest {
        brand {
            id
            name
        }
    }
`;

function donorData(id, name = 'Cached donor') {
    return {
        donor: [{__typename: 'donor', id, name}],
        donor_aggregated: [{
            __typename: 'donor_aggregated',
            count: {__typename: 'count', id: '1'},
        }],
    };
}

function createClient({failRefetch = false} = {}) {
    const requestNames = [];
    const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new ApolloLink((operation) => new Observable((observer) => {
            requestNames.push(operation.operationName);
            if (failRefetch) {
                observer.error(new Error('Network unavailable'));
                return;
            }

            if (operation.operationName === 'DonorCountForCacheTest') {
                observer.next({data: {donor_aggregated: donorData('refetched-donor').donor_aggregated}});
            } else {
                observer.next({data: donorData('refetched-donor', 'Refetched donor')});
            }
            observer.complete();
        })),
    });

    return {client, getRequestNames: () => requestNames};
}

describe('donor cache invalidation', () => {
    it('evicts donor list and count variants across pagination and filters', async () => {
        const {client} = createClient();
        const variants = [
            {limit: 20, page: 1, filter: {status: {_eq: 'published'}}},
            {limit: 20, page: 2, filter: {status: {_eq: 'draft'}}},
        ];

        variants.forEach((variables, index) => {
            client.cache.writeQuery({
                query: DONORS_QUERY,
                variables,
                data: donorData(`cached-donor-${index}`),
            });
            client.cache.writeQuery({
                query: DONOR_COUNT_QUERY,
                variables,
                data: {donor_aggregated: donorData(`cached-donor-${index}`).donor_aggregated},
            });
        });

        await invalidateDonorCache(client);

        for (const variables of variants) {
            assert.equal(client.cache.readQuery({query: DONORS_QUERY, variables}), null);
            assert.equal(client.cache.readQuery({query: DONOR_COUNT_QUERY, variables}), null);
        }
        client.stop();
    });

    it('refetches active donor list and aggregate queries and preserves unrelated cache data', async () => {
        const {client, getRequestNames} = createClient();
        const variables = {limit: 20, page: 1, filter: {status: {_eq: 'published'}}};
        client.cache.writeQuery({query: DONORS_QUERY, variables, data: donorData('cached-donor')});
        client.cache.writeQuery({
            query: DONOR_COUNT_QUERY,
            variables: {filter: variables.filter},
            data: {donor_aggregated: donorData('cached-donor').donor_aggregated},
        });
        client.cache.writeQuery({
            query: BRANDS_QUERY,
            data: {brand: [{__typename: 'brand', id: 'brand-1', name: 'Example'}]},
        });
        const donorsSubscription = client.watchQuery({query: DONORS_QUERY, variables}).subscribe(() => {
        });
        const countSubscription = client.watchQuery({
            query: DONOR_COUNT_QUERY,
            variables: {filter: variables.filter},
        }).subscribe(() => {
        });

        await invalidateDonorCache(client);

        assert.ok(getRequestNames().includes('DonorsForCacheTest'));
        assert.ok(getRequestNames().includes('DonorCountForCacheTest'));
        assert.equal(client.cache.readQuery({query: DONORS_QUERY, variables})?.donor[0]?.id, 'refetched-donor');
        assert.equal(client.cache.readQuery({
            query: DONOR_COUNT_QUERY,
            variables: {filter: variables.filter},
        })?.donor_aggregated[0]?.count?.id, '1');
        assert.equal(client.cache.readQuery({query: BRANDS_QUERY})?.brand[0]?.name, 'Example');
        donorsSubscription.unsubscribe();
        countSubscription.unsubscribe();
        client.stop();
    });

    it('does not throw when an active donor query fails to refetch', async () => {
        const {client, getRequestNames} = createClient({failRefetch: true});
        const variables = {limit: 20, page: 1, filter: {status: {_eq: 'published'}}};
        client.cache.writeQuery({query: DONORS_QUERY, variables, data: donorData('cached-donor')});
        const subscription = client.watchQuery({query: DONORS_QUERY, variables}).subscribe({
            error() {
                // The failed refresh is expected; it must not affect donor creation.
            },
        });

        await assert.doesNotReject(invalidateDonorCache(client));

        assert.ok(getRequestNames().includes('DonorsForCacheTest'));
        subscription.unsubscribe();
        client.stop();
    });
});