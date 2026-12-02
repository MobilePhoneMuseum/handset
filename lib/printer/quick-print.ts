import type {Notify} from '@/lib/notify';
import type {LabelTemplate, PrinterContextValue} from '@/lib/printer/types';

/** Prints `copies` small labels for one item, reporting the outcome through `notify`. */
export async function quickPrintLabel<T, Content>(
    printer: Pick<PrinterContextValue, 'isConnected' | 'printLabel'>,
    item: T,
    template: LabelTemplate<T, Content>,
    copies: number,
    notify: Notify,
): Promise<boolean> {
    if (!printer.isConnected) {
        notify({type: 'error', description: 'Printer is not connected. Please connect via printer settings.'});
        return false;
    }
    try {
        const ok = await printer.printLabel(item, template, {labelSize: 'small_50x20', copies});
        if (ok) {
            notify({
                type: 'success',
                description: `Printed ${copies === 1 ? 'label' : 'labels'} for ${template.displayName(item)}`,
            });
        } else {
            notify({type: 'error', description: 'Print job failed.'});
        }
        return ok;
    } catch {
        notify({type: 'error', description: 'An error occurred while printing.'});
        return false;
    }
}
