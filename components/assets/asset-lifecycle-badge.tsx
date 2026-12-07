import {HugeiconsIcon} from '@hugeicons/react';
import {
    Archive02Icon,
    Bookmark02Icon,
    Cancel01Icon,
    Delete02Icon,
    DollarCircleIcon,
    Link04Icon,
} from '@hugeicons/core-free-icons';
import {Badge} from '@/components/ui/badge';
import {type AssetLifecycle, getAssetLifecycleLabel, isAssetLifecycle} from '@/lib/asset-lifecycle';

const lifecyclePresentation: Record<AssetLifecycle, {
    variant: 'default' | 'secondary' | 'destructive';
    icon: typeof Archive02Icon;
}> = {
    stored: {variant: 'default', icon: Archive02Icon},
    reserved: {variant: 'secondary', icon: Bookmark02Icon},
    sold: {variant: 'secondary', icon: DollarCircleIcon},
    write_off: {variant: 'destructive', icon: Delete02Icon},
    lost: {variant: 'destructive', icon: Cancel01Icon},
    external: {variant: 'secondary', icon: Link04Icon},
};

export function AssetLifecycleBadge({lifecycle}: { lifecycle?: string | null }) {
    if (!lifecycle) return <span>—</span>;
    const presentation = isAssetLifecycle(lifecycle) ? lifecyclePresentation[lifecycle] : undefined;

    return (
        <Badge variant={presentation?.variant}>
            {presentation?.icon && <HugeiconsIcon icon={presentation.icon}/>}
            {getAssetLifecycleLabel(lifecycle)}
        </Badge>
    );
}
