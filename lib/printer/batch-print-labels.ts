import type {Notify} from '@/lib/notify';
import type {LabelTemplate, PrinterContextValue} from '@/lib/printer/types';

/**
 * Prints one label for each selected list row, reporting the outcome through `notify`. Returns true if any printed,
 * so the caller can clear the selection; on failure it stays, ready to try again.
 */
export async function batchPrintLabels<T, Content>(
    printer: Pick<PrinterContextValue, 'isConnected' | 'printBatchLabels'>,
    items: T[],
    template: LabelTemplate<T, Content>,
    notify: Notify,
): Promise<boolean> {
    if (!printer.isConnected) {
        notify({
            type: 'error',
            description: 'Printer is not connected. Please connect via printer settings in the sidebar.'
        });
        return false;
    }

    try {
        const {success, failed} = await printer.printBatchLabels(items, template);
        if (success === 0) {
            notify({type: 'error', description: 'Batch printing failed. Please check printer connection.'});
            return false;
        }
        notify({
            type: 'success',
            description: `Printed ${success} label${success > 1 ? 's' : ''}${failed > 0 ? ` (${failed} failed)` : ''}`,
        });
        return true;
    } catch {
        notify({type: 'error', description: 'An error occurred during batch printing.'});
        return false;
    }
}
