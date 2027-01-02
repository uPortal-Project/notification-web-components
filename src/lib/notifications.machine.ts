import { assign, fromCallback, fromPromise, setup } from 'xstate';
import {
    fetchNotifications,
    sameRequest,
    NotAuthorizedError,
    type FetchedNotifications,
    type Notification,
    type NotificationRequest,
} from './notifications-api';

export interface NotificationsInput {
    readonly request: NotificationRequest;
    /** Asks again this long after each answer. Leave it out, or give 0, to ask once. */
    readonly refreshMs?: number | undefined;
}

interface NotificationsContext {
    readonly request: NotificationRequest;
    readonly refreshMs: number;
    /** Whose notifications they are, see FetchedNotifications. */
    readonly user: string;
    readonly notifications: readonly Notification[];
}

export type NotificationsEvent =
    /** The host's properties, at every update. */
    ({ readonly type: 'request.changed' } & NotificationsInput) | { readonly type: 'refresh.due' };

/** Logs a failure where a site's developer looks for it. */
export function reportError(error: unknown): void {
    console.error(error);
}

/**
 * Gets the user's notifications, for the components that show them all: `loading`, then `settled.ready`
 * or `settled.failed` (`request`, or `authorization` when the portal gives no ID token).
 *
 * With `refreshMs` it asks again after each answer or failure. The notifications stay while it
 * does, and after a failure.
 */
export const notificationsMachine = setup({
    // oxlint-disable-next-line typescript/no-unnecessary-type-assertion, typescript/no-unsafe-type-assertion -- XState reads the machine's types from it
    types: {} as {
        input: NotificationsInput;
        context: NotificationsContext;
        events: NotificationsEvent;
    },
    actors: {
        fetchNotifications: fromPromise<FetchedNotifications, NotificationRequest>(
            ({ input, signal }) => fetchNotifications(input, signal),
        ),
        // An actor and not an `after` transition: one that ActorController restores after the
        // element moved starts its actors again, but not its timers
        refreshTimer: fromCallback<NotificationsEvent, number>(({ input, sendBack }) => {
            if (!(input > 0)) {
                return undefined;
            }
            const timer = setTimeout(() => {
                sendBack({ type: 'refresh.due' });
            }, input);
            return () => {
                clearTimeout(timer);
            };
        }),
    },
    actions: {
        report: (_, params: { readonly error: unknown }) => {
            reportError(params.error);
        },
    },
    guards: {
        isNewRequest: ({ context }, { request, refreshMs = 0 }: NotificationsInput) =>
            !sameRequest(request, context.request) || !Object.is(refreshMs, context.refreshMs),
        notAuthorized: (_, params: { readonly error: unknown }) =>
            params.error instanceof NotAuthorizedError,
    },
}).createMachine({
    id: 'notifications',
    context: ({ input }) => ({
        request: input.request,
        refreshMs: input.refreshMs ?? 0,
        user: '',
        notifications: [],
    }),
    initial: 'loading',
    on: {
        'request.changed': {
            guard: { type: 'isNewRequest', params: ({ event }) => event },
            target: '.loading',
            reenter: true,
            actions: assign({
                request: ({ event }) => event.request,
                refreshMs: ({ event }) => event.refreshMs ?? 0,
                notifications: [],
            }),
        },
    },
    states: {
        loading: {
            invoke: {
                src: 'fetchNotifications',
                id: 'fetchNotifications',
                input: ({ context }) => context.request,
                onDone: {
                    target: 'settled.ready',
                    actions: assign(({ event }) => event.output),
                },
                onError: [
                    {
                        guard: { type: 'notAuthorized', params: ({ event }) => event },
                        target: 'settled.failed.authorization',
                        actions: { type: 'report', params: ({ event }) => event },
                    },
                    {
                        target: 'settled.failed.request',
                        actions: { type: 'report', params: ({ event }) => event },
                    },
                ],
            },
        },
        settled: {
            invoke: {
                src: 'refreshTimer',
                input: ({ context }) => context.refreshMs,
            },
            on: { 'refresh.due': 'loading' },
            initial: 'ready',
            states: {
                ready: {},
                failed: { initial: 'request', states: { request: {}, authorization: {} } },
            },
        },
    },
});

export type NotificationsMachine = typeof notificationsMachine;
