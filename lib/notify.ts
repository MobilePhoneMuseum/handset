export type Notification = {
    type: 'success' | 'error' | 'warning';
    description: string;
};

export type Notify = (notification: Notification) => void;
