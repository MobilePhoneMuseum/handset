import type {Notification, Notify} from '@/lib/notify';
import type {LabelTemplate, PrinterContextValue} from '@/lib/printer/types';

// Printing with feedback: progress while a job runs, then its outcome. Only type imports here, so tests can load this
// file directly.

/** Dispatched on window to open the printer settings dialog; see PrinterStatusButton. */
export const OPEN_PRINTER_SETTINGS_EVENT = 'handset:open-printer-settings';

export function openPrinterSettings() {
    window.dispatchEvent(new Event(OPEN_PRINTER_SETTINGS_EVENT));
}

/** The error shown when printing without a connected printer, with a button that opens printer settings. */
export function printerNotConnected(): Notification {
    return {
        type: 'error',
        description: 'Printer is not connected. Connect one in printer settings.',
        actionProps: {children: 'Printer Settings', onClick: openPrinterSettings},
    };
}

let jobCount = 0;

/**
 * Shows `description` (e.g. "Printing 3 labels...") until the job ends, and returns the Notify to report its outcome
 * with: that notification replaces the progress one and hides as usual.
 */
export function startPrintJob(notify: Notify, description: string): Notify {
    const id = `print-job-${++jobCount}`;
    notify({id, type: 'loading', description, timeout: 0});
    return (notification) => notify({...notification, id, timeout: undefined});
}

/** Prints `copies` labels of the configured size for one item, reporting the outcome through `notify`. */
export async function quickPrintLabel<T, Content>(
    printer: Pick<PrinterContextValue, 'isConnected' | 'printLabel'>,
    item: T,
    template: LabelTemplate<T, Content>,
    copies: number,
    notify: Notify,
): Promise<boolean> {
    if (!printer.isConnected) {
        notify(printerNotConnected());
        return false;
    }
    const labels = copies === 1 ? 'label' : 'labels';
    const finish = startPrintJob(notify, `Printing ${labels} for ${template.displayName(item)}...`);
    try {
        const ok = await printer.printLabel(item, template, {copies});
        if (ok) {
            finish({type: 'success', description: `Printed ${labels} for ${template.displayName(item)}`});
        } else {
            finish({type: 'error', description: 'Print job failed.'});
        }
        return ok;
    } catch {
        finish({type: 'error', description: 'An error occurred while printing.'});
        return false;
    }
}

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
        notify(printerNotConnected());
        return false;
    }

    const finish = startPrintJob(notify, `Printing ${items.length} label${items.length === 1 ? '' : 's'}...`);
    try {
        const {success, failed} = await printer.printBatchLabels(items, template);
        if (success === 0) {
            finish({type: 'error', description: 'Batch printing failed. Please check printer connection.'});
            return false;
        }
        // Some printed, so the selection clears; a warning says how many need printing again.
        finish({
            type: failed > 0 ? 'warning' : 'success',
            description: `Printed ${success} label${success === 1 ? '' : 's'}${failed > 0 ? ` (${failed} failed)` : ''}.`,
        });
        return true;
    } catch {
        finish({type: 'error', description: 'An error occurred during batch printing.'});
        return false;
    }
}
