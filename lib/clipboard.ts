import type {Notify} from '@/lib/notify';

export async function copyToClipboard(text: string, notify: Notify): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text);
        notify({type: 'success', description: `Copied ${text}`});
        return true;
    } catch {
        notify({type: 'error', description: 'Unable to copy to the clipboard.'});
        return false;
    }
}
