export interface BatchPrintResult {
    success: number;
    failed: number;
}

export async function processBatchPrint<Item, Document>(
    items: readonly Item[],
    buildDocument: (item: Item) => Promise<Document>,
    sendDocument: (document: Document) => Promise<unknown>,
    onError: (error: unknown) => void = () => {
    },
): Promise<BatchPrintResult> {
    let success = 0;
    let failed = 0;

    for (const item of items) {
        try {
            const document = await buildDocument(item);
            await sendDocument(document);
            success++;
        } catch (error) {
            failed++;
            onError(error);
        }
    }

    return {success, failed};
}