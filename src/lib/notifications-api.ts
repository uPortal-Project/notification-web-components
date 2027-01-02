import { mayReceiveToken } from './token-origins';

/** The part of a notification that the components read. Any of it can be missing or null. */
export interface Notification {
    /** A string in the portal's API; other sources can have numbers. */
    readonly id?: string | number | null;
    readonly title?: string | null;
    /** HTML, see clean-html.ts. */
    readonly body?: string | null;
    readonly url?: string | null;
    readonly linkText?: string | null;
    readonly source?: string | null;
    readonly image?: string | null;
    readonly dueDate?: { readonly time: number } | null;
    readonly redirect?: boolean | null;
    readonly attributes?: Readonly<Record<string, readonly string[] | null>> | null;
    readonly availableActions?: readonly NotificationAction[] | null;
}

export interface NotificationAction {
    readonly id?: string | null;
    readonly label?: string | null;
    readonly apiUrl?: string | null;
}

/** Where and how a component gets its notifications. */
export interface NotificationRequest {
    readonly notificationApiUrl: string;
    /** A query string without the question mark. */
    readonly filter?: string;
    readonly userInfoApiUrl: string;
    /** Asks without an ID token, for a page without a portal. */
    readonly debug: boolean;
    /** Other origins that may get the ID token, see token-origins.ts. */
    readonly tokenOrigins: string;
}

/** Whether both ask for the same, so that there is no need to ask again. */
export function sameRequest(one: NotificationRequest, other: NotificationRequest): boolean {
    // Not ===, because a page can set any value, also NaN
    return (
        Object.is(one.notificationApiUrl, other.notificationApiUrl) &&
        Object.is(one.filter, other.filter) &&
        Object.is(one.userInfoApiUrl, other.userInfoApiUrl) &&
        Object.is(one.debug, other.debug) &&
        Object.is(one.tokenOrigins, other.tokenOrigins)
    );
}

const JWT = /^[\w-]+(?:\.[\w-]*){2,}$/;

/** The user's signed ID token, from the portal's OpenID Connect userinfo endpoint. */
async function idToken(url: string, signal: AbortSignal): Promise<string> {
    const response = await fetch(url, { credentials: 'include', signal });
    if (!response.ok) {
        throw new Error(`${url} answered ${response.status}`);
    }
    const token = (await response.text()).trim();
    if (!JWT.test(token)) {
        throw new Error(`${url} did not answer with a token`);
    }
    return token;
}

function withFilter(url: string, filter: string | undefined): string {
    if (filter === undefined || filter === '') {
        return url;
    }
    return `${url}${url.includes('?') ? '&' : '?'}${filter}`;
}

function isNotifications(value: unknown): value is Notification[] {
    return (
        Array.isArray(value) && value.every((entry) => typeof entry === 'object' && entry !== null)
    );
}

/** Thrown when the portal gives no ID token, so the notification API was not asked. */
export class NotAuthorizedError extends Error {
    override readonly name = 'NotAuthorizedError';
}

export interface FetchedNotifications {
    /** The user name in the ID token, or nothing without one. */
    readonly user: string;
    readonly notifications: readonly Notification[];
}

/** The subject of an ID token, to tell people apart. The API is what checks the token. */
function subject(token: string): string {
    try {
        const payload = token.split('.')[1] ?? '';
        const claims: unknown = JSON.parse(atob(payload.replaceAll('-', '+').replaceAll('_', '/')));
        return typeof claims === 'object' && claims !== null && 'sub' in claims
            ? String(claims.sub)
            : '';
    } catch {
        return '';
    }
}

/**
 * Gets the user's notifications, with an ID token from the portal if the API may have it. An API on
 * another origin gets no cookies.
 */
export async function fetchNotifications(
    request: NotificationRequest,
    signal: AbortSignal,
): Promise<FetchedNotifications> {
    // Resolved once: the base of the page can change while the token loads, and then a relative
    // address would lead somewhere that was not checked
    const url = new URL(withFilter(request.notificationApiUrl, request.filter), document.baseURI)
        .href;
    const headers: Record<string, string> = { Accept: 'application/json' };
    let user = '';
    if (!request.debug && mayReceiveToken(url, request.tokenOrigins)) {
        try {
            const token = await idToken(request.userInfoApiUrl, signal);
            headers['Authorization'] = `Bearer ${token}`;
            headers['Content-Type'] = 'application/jwt';
            user = subject(token);
        } catch (error) {
            throw new NotAuthorizedError('No ID token', { cause: error });
        }
    }
    const response = await fetch(url, { headers, credentials: 'same-origin', signal });
    if (!response.ok) {
        throw new Error(`${url} answered ${response.status}`);
    }
    const body: unknown = await response.json();
    if (!isNotifications(body)) {
        throw new Error(`${url} did not answer with a list of notifications`);
    }
    return { user, notifications: body };
}

/** Whether the user has read it. A notification without the attribute counts as read. */
export function isRead(notification: Notification): boolean {
    return notification.attributes?.['READ']?.[0]?.toLowerCase() !== 'false';
}

/** The action that marks a notification as read and then redirects to its address. */
export function redirectAction(notification: Notification): NotificationAction | undefined {
    return notification.availableActions?.find(({ id }) => id === 'MarkAsReadAndRedirectAction');
}
