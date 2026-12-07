import {useCallback, useSyncExternalStore} from "react"
import {useLocalStorage} from "react-use"
import {LABEL_SIZES, type LabelSize, PRINTER_CONNECTION_TYPES, type SavedPrinter} from "@/lib/printer/types"

interface LocalConfigurationOption<T> {
    get: () => T
    set: (value: T) => void
    useValue: () => T
    useSetting: () => [T, (value: T) => void]
}

function createLocalConfigurationOption<T>(
    storageKey: string,
    defaultValue: T,
    isValid: (value: unknown) => value is T,
    invalidMessage: string,
): LocalConfigurationOption<T> {
    const subscribers = new Set<() => void>()

    const get = (): T => {
        try {
            const storedValue = window.localStorage.getItem(storageKey)
            if (storedValue === null) return defaultValue

            const parsed: unknown = JSON.parse(storedValue)
            return isValid(parsed) ? parsed : defaultValue
        } catch {
            return defaultValue
        }
    }

    const subscribe = (subscriber: () => void): () => void => {
        subscribers.add(subscriber)
        const handleStorage = (event: StorageEvent) => {
            if (event.key === storageKey || event.key === null) subscriber()
        }
        if (typeof window !== "undefined") window.addEventListener("storage", handleStorage)

        return () => {
            subscribers.delete(subscriber)
            if (typeof window !== "undefined") window.removeEventListener("storage", handleStorage)
        }
    }

    const notifySubscribers = (): void => {
        subscribers.forEach((subscriber) => subscriber())
    }

    const set = (value: T): void => {
        try {
            window.localStorage.setItem(storageKey, JSON.stringify(value))
        } catch {
            // Storage can be full or blocked; the setting just won't persist
        }
        notifySubscribers()
    }

    const useValue = (): T => useSyncExternalStore(subscribe, get, () => defaultValue)

    const useSetting = (): [T, (value: T) => void] => {
        const [storedValue, setStoredValue] = useLocalStorage<T>(storageKey, defaultValue, {
            raw: false,
            serializer: (value) => JSON.stringify(value),
            deserializer: (value) => {
                const parsed: unknown = JSON.parse(value)
                if (!isValid(parsed)) {
                    throw new TypeError(invalidMessage)
                }
                return parsed
            },
        })
        const setValue = useCallback((value: T) => {
            setStoredValue(value)
            notifySubscribers()
        }, [setStoredValue])

        return [isValid(storedValue) ? storedValue : defaultValue, setValue]
    }

    return {get, set, useValue, useSetting}
}

const labelAutoprint = createLocalConfigurationOption<boolean>(
    "LABEL_AUTOPRINT",
    false,
    (value): value is boolean => typeof value === "boolean",
    "LABEL_AUTOPRINT must be a boolean",
)

export const getLabelAutoprint = labelAutoprint.get
export const useLabelAutoprintEnabled = labelAutoprint.useValue
export const useLabelAutoprint = labelAutoprint.useSetting

const auditMarkImeiScans = createLocalConfigurationOption<boolean>(
    "AUDIT_MARK_IMEI_SCANS",
    false,
    (value): value is boolean => typeof value === "boolean",
    "AUDIT_MARK_IMEI_SCANS must be a boolean",
)

/** In Audit Mode, IMEI/Serial scans also switch on that product's label printing toggle. */
export const useAuditMarkImeiScansEnabled = auditMarkImeiScans.useValue
export const useAuditMarkImeiScans = auditMarkImeiScans.useSetting

const scanVibration = createLocalConfigurationOption<boolean>(
    "SCAN_VIBRATION",
    true,
    (value): value is boolean => typeof value === "boolean",
    "SCAN_VIBRATION must be a boolean",
)

/** Vibrate on each scan's outcome in Quick Scan and Audit Mode, where the device supports it. */
export const getScanVibration = scanVibration.get
export const useScanVibration = scanVibration.useSetting

const scanSound = createLocalConfigurationOption<boolean>(
    "SCAN_SOUND",
    false,
    (value): value is boolean => typeof value === "boolean",
    "SCAN_SOUND must be a boolean",
)

/** Beep on each scan's outcome in Quick Scan and Audit Mode. */
export const getScanSound = scanSound.get
export const useScanSound = scanSound.useSetting

export const LABEL_SIZE_DEFAULT: LabelSize = "small_50x20"

const labelSize = createLocalConfigurationOption<LabelSize>(
    "LABEL_SIZE",
    LABEL_SIZE_DEFAULT,
    (value): value is LabelSize => (LABEL_SIZES as readonly unknown[]).includes(value),
    `LABEL_SIZE must be one of ${LABEL_SIZES.join(", ")}`,
)

/** The label size loaded in the printer, used by every print job that doesn't choose its own size. */
export const getLabelSize = labelSize.get
export const useCurrentLabelSize = labelSize.useValue
export const useLabelSize = labelSize.useSetting

const savedPrinter = createLocalConfigurationOption<SavedPrinter | null>(
    "PRINTER",
    null,
    (value): value is SavedPrinter | null => value === null || (
        typeof value === "object"
        && (PRINTER_CONNECTION_TYPES as readonly unknown[]).includes((value as SavedPrinter).connection)
        && typeof (value as SavedPrinter).id === "string"
        && typeof (value as SavedPrinter).name === "string"
    ),
    "PRINTER must be null or a saved printer",
)

/** The printer this browser last connected to, reconnected automatically on the next visit. */
export const getSavedPrinter = savedPrinter.get
export const setSavedPrinter = savedPrinter.set

export type RememberedLocation = { id: string; name: string | null; slug: string | null; type: string | null }

const lastLocation = createLocalConfigurationOption<RememberedLocation | null>(
    "LAST_LOCATION",
    null,
    (value): value is RememberedLocation | null => value === null || (
        typeof value === "object"
        && typeof (value as RememberedLocation).id === "string"
        && (value as RememberedLocation).id !== ""
    ),
    "LAST_LOCATION must be null or a location",
)

/**
 * The location of the last Product or Asset registered on this device, suggested for the next one. Read with the
 * getter after mount rather than a hook: each read parses a fresh object, which useSyncExternalStore can't snapshot.
 */
export const getLastLocation = lastLocation.get
export const setLastLocation = lastLocation.set
