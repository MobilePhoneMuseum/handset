export const LOCATION_TYPE_OPTIONS = [
    {value: 'site', label: 'Physical Location'},
    {value: 'zone', label: 'Zone'},
    {value: 'container', label: 'Container'},
];

export function getLocationTypeLabel(type?: string | null) {
    return LOCATION_TYPE_OPTIONS.find(({value}) => value === type)?.label ?? type;
}