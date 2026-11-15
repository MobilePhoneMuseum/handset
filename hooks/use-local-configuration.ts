import {useCallback, useSyncExternalStore} from "react"
import {useLocalStorage} from "react-use"

const LABEL_AUTOPRINT_STORAGE_KEY = "LABEL_AUTOPRINT"
const LABEL_AUTOPRINT_DEFAULT = false
const labelAutoprintSubscribers = new Set<() => void>()

export function getLabelAutoprint(): boolean {
    try {
        const storedValue = window.localStorage.getItem(LABEL_AUTOPRINT_STORAGE_KEY)
        if (storedValue === null) return LABEL_AUTOPRINT_DEFAULT

        const parsed: unknown = JSON.parse(storedValue)
        return typeof parsed === "boolean" ? parsed : LABEL_AUTOPRINT_DEFAULT
    } catch {
        return LABEL_AUTOPRINT_DEFAULT
    }
}

function subscribeToLabelAutoprint(subscriber: () => void): () => void {
    labelAutoprintSubscribers.add(subscriber)
    const handleStorage = (event: StorageEvent) => {
        if (event.key === LABEL_AUTOPRINT_STORAGE_KEY || event.key === null) subscriber()
    }
    if (typeof window !== "undefined") window.addEventListener("storage", handleStorage)

    return () => {
        labelAutoprintSubscribers.delete(subscriber)
        if (typeof window !== "undefined") window.removeEventListener("storage", handleStorage)
    }
}

function notifyLabelAutoprintSubscribers(): void {
    labelAutoprintSubscribers.forEach((subscriber) => subscriber())
}

export function useLabelAutoprintEnabled(): boolean {
    return useSyncExternalStore(
        subscribeToLabelAutoprint,
        getLabelAutoprint,
        () => LABEL_AUTOPRINT_DEFAULT,
    )
}

export function useLabelAutoprint(): [boolean, (value: boolean) => void] {
    const [storedValue, setStoredValue] = useLocalStorage<boolean>(LABEL_AUTOPRINT_STORAGE_KEY, LABEL_AUTOPRINT_DEFAULT, {
        raw: false,
        serializer: (value) => JSON.stringify(value),
        deserializer: (value) => {
            const parsed: unknown = JSON.parse(value)
            if (typeof parsed !== "boolean") {
                throw new TypeError("LABEL_AUTOPRINT must be a boolean")
            }
            return parsed
        },
    })
    const setLabelAutoprint = useCallback((value: boolean) => {
        setStoredValue(value)
        notifyLabelAutoprintSubscribers()
    }, [setStoredValue])

    return [storedValue === true, setLabelAutoprint]
}