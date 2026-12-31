import { assign, fromPromise, setup } from 'xstate';
import {
    fetchNotifications,
    type FetchedNotifications,
    type Notification,
    type NotificationRequest,
} from '../../../src/lib/notifications-api';
import { reportError } from '../../../src/lib/notifications.machine';

interface ModalContext {
    readonly request: NotificationRequest;
    /** The notifications that the user has not closed or answered; the first one is shown. */
    readonly queue: readonly Notification[];
}

export type NotificationModalEvent =
    | { readonly type: 'request.changed'; readonly request: NotificationRequest }
    /** The user closed the notification. */
    | { readonly type: 'dismiss' }
    /** The user chose one of the notification's actions. */
    | { readonly type: 'answer' };

/** Whether the user has to choose an action, and so can't close the notification. */
export function needsAnswer(notification: Notification | undefined): boolean {
    return (notification?.availableActions?.length ?? 0) > 0;
}

/**
 * Shows the user's notifications one after another: `loading`, `showing` while there are any,
 * then `done`. A failed request also ends in `done`, because the user asked for nothing.
 */
export const notificationModalMachine = setup({
    // oxlint-disable-next-line typescript/no-unnecessary-type-assertion, typescript/no-unsafe-type-assertion -- XState reads the machine's types from it
    types: {} as {
        input: { readonly request: NotificationRequest };
        context: ModalContext;
        events: NotificationModalEvent;
    },
    actors: {
        fetchNotifications: fromPromise<FetchedNotifications, NotificationRequest>(
            ({ input, signal }) => fetchNotifications(input, signal),
        ),
    },
    actions: {
        report: (_, params: { readonly error: unknown }) => {
            reportError(params.error);
        },
        next: assign({ queue: ({ context }) => context.queue.slice(1) }),
    },
    guards: {
        isEmpty: ({ context }) => context.queue.length === 0,
        canDismiss: ({ context }) => !needsAnswer(context.queue[0]),
        canAnswer: ({ context }) => needsAnswer(context.queue[0]),
    },
}).createMachine({
    id: 'notification-modal',
    context: ({ input }) => ({ request: input.request, queue: [] }),
    initial: 'loading',
    on: {
        'request.changed': {
            target: '.loading',
            reenter: true,
            actions: assign({ request: ({ event }) => event.request, queue: [] }),
        },
    },
    states: {
        loading: {
            invoke: {
                src: 'fetchNotifications',
                id: 'fetchNotifications',
                input: ({ context }) => context.request,
                onDone: {
                    target: 'showing',
                    actions: assign({ queue: ({ event }) => event.output.notifications }),
                },
                onError: {
                    target: 'done',
                    actions: { type: 'report', params: ({ event }) => event },
                },
            },
        },
        showing: {
            always: { guard: 'isEmpty', target: 'done' },
            on: {
                dismiss: { guard: 'canDismiss', actions: 'next' },
                answer: { guard: 'canAnswer', actions: 'next' },
            },
        },
        done: {},
    },
});

export type NotificationModalMachine = typeof notificationModalMachine;
