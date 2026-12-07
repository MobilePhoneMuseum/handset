export function getLocationStatusLabel(status?: string | null) {
    switch (status) {
        case 'deleted':
            return 'Legacy';
        case 'draft':
            return 'Proposed';
        case 'published':
            return 'Active';
        default:
            return status;
    }
}