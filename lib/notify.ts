export type Notification = {
    type: 'success' | 'error' | 'warning' | 'loading';
    description: string;
    /** A later notification with the same id replaces this one in place, e.g. "Printing..." becoming its outcome. */
    id?: string;
    /** Milliseconds until it hides: 0 keeps it until closed; undefined (when set) restores the default. */
    timeout?: number;
    /** A button in the notification, e.g. one that opens the settings that would fix an error. */
    actionProps?: { children: string; onClick: () => void };
};

export type Notify = (notification: Notification) => void;
