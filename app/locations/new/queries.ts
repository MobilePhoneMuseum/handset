import {gql} from '@apollo/client';

export const CREATE_LOCATION = gql`
    mutation CreateLocation($data: create_archive_location_input!) {
        create_archive_location_item(data: $data) {
            id
            name
            slug
            type
            description
            status
            location {
                id
                name
            }
        }
    }
`;

export const UPDATE_LOCATION_PARENT = gql`
    mutation UpdateLocationParent($id: ID!, $data: update_archive_location_input!) {
        update_archive_location_item(id: $id, data: $data) {
            id
            location {
                id
                name
            }
        }
    }
`;