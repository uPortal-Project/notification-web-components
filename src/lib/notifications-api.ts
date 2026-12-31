/** The part of a notification that the components read. Any of it can be missing or null. */
export interface Notification {
    readonly id?: string | null;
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
    /** `include` also sends cookies to an API on another origin. */
    readonly credentials: RequestCredentials;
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

/** Gets an ID token from the portal, and the user's notifications with it. */
export async function fetchNotifications(
    request: NotificationRequest,
    signal: AbortSignal,
): Promise<readonly Notification[]> {
    const headers: Record<string, string> = {
        Accept: 'application/json',
        'Content-Type': 'application/jwt',
    };
    if (!request.debug) {
        try {
            headers['Authorization'] = `Bearer ${await idToken(request.userInfoApiUrl, signal)}`;
        } catch (error) {
            throw new NotAuthorizedError('No ID token', { cause: error });
        }
    }
    const url = withFilter(request.notificationApiUrl, request.filter);
    const response = await fetch(url, { headers, credentials: request.credentials, signal });
    if (!response.ok) {
        throw new Error(`${url} answered ${response.status}`);
    }
    const body: unknown = await response.json();
    if (!isNotifications(body)) {
        throw new Error(`${url} did not answer with a list of notifications`);
    }
    return body;
}

/** Whether the user has read it. A notification without the attribute counts as read. */
export function isRead(notification: Notification): boolean {
    return notification.attributes?.['READ']?.[0]?.toLowerCase() !== 'false';
}

/** The action that marks a notification as read and then redirects to its address. */
export function redirectAction(notification: Notification): NotificationAction | undefined {
    return notification.availableActions?.find(({ id }) => id === 'MarkAsReadAndRedirectAction');
}
