import type { Notification } from '../../../src/lib/notifications-api';

/** Remembers which notifications a person has dismissed. */
export interface DismissalStore {
    read(user: string): readonly string[];
    write(user: string, keys: readonly string[]): void;
}

const PREFIX = 'uportal:notification-banner:dismissed:';

function isKeys(value: unknown): value is string[] {
    return Array.isArray(value) && value.every((key) => typeof key === 'string');
}

/**
 * Keeps them in the session storage of the tab, by user name, so that the next person to sign in
 * there sees everything.
 */
export const sessionDismissals: DismissalStore = {
    read(user) {
        try {
            const keys: unknown = JSON.parse(sessionStorage.getItem(PREFIX + user) ?? '[]');
            return isKeys(keys) ? keys : [];
        } catch {
            // Storage that is turned off, or something else under this name
            return [];
        }
    },
    write(user, keys) {
        try {
            sessionStorage.setItem(PREFIX + user, JSON.stringify(keys));
        } catch {
            // Storage that is turned off or full: the machine remembers them until the next page
        }
    },
};

/** What a dismissal is remembered by: the id, or the text of a notification without one. */
export function dismissalKey({ id, title, body }: Notification): string {
    return id ? String(id) : JSON.stringify([title ?? '', body ?? '']);
}
