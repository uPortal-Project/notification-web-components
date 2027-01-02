import { assign, emit, setup } from 'xstate';
import type { Notification } from '../../../src/lib/notifications-api';
import { dismissalKey, type DismissalStore } from './dismissals';

export type DismissalsEvent =
    /** The last answer of the API, at every update of the host. */
    | {
          readonly type: 'loaded';
          readonly user: string;
          readonly notifications: readonly Notification[];
      }
    | { readonly type: 'dismiss'; readonly key: string };

/** The focus moves on from the notification that was dismissed, once it is gone. */
interface FocusRequested {
    readonly type: 'focus.requested';
    /** Where the notification was. */
    readonly index: number;
}

interface DismissalsContext {
    /** A function, because XState saves the context when the element moves, and looks into objects. */
    readonly store: () => DismissalStore;
    readonly user: string;
    /** The answer that `shown` comes from. */
    readonly loaded: readonly Notification[] | undefined;
    /** What the person dismissed here, in case the store can't keep it. */
    readonly dismissed: readonly string[];
    /** The notifications that the person has not dismissed. */
    readonly shown: readonly Notification[];
    /** The one dismissed last, for the announcement. */
    readonly last: Notification | undefined;
}

/**
 * Leaves out the notifications that the person has dismissed: `empty`, or `showing` while there
 * are others.
 */
export const dismissalsMachine = setup({
    // oxlint-disable-next-line typescript/no-unnecessary-type-assertion, typescript/no-unsafe-type-assertion -- XState reads the machine's types from it
    types: {} as {
        input: { readonly store: DismissalStore };
        context: DismissalsContext;
        events: DismissalsEvent;
        emitted: FocusRequested;
    },
    actions: {
        remember: ({ context }, { key }: { readonly key: string }) => {
            const { user } = context;
            const store = context.store();
            store.write(user, [...new Set([...store.read(user), key])]);
        },
    },
    guards: {
        isNewAnswer: (
            { context },
            {
                user,
                notifications,
            }: Pick<DismissalsEvent & { type: 'loaded' }, 'user' | 'notifications'>,
        ) => notifications !== context.loaded || user !== context.user,
        isEmpty: ({ context }) => context.shown.length === 0,
    },
}).createMachine({
    id: 'dismissals',
    context: ({ input }) => ({
        store: () => input.store,
        user: '',
        loaded: undefined,
        dismissed: [],
        shown: [],
        last: undefined,
    }),
    initial: 'empty',
    on: {
        loaded: {
            guard: { type: 'isNewAnswer', params: ({ event }) => event },
            target: '.showing',
            actions: assign(({ context, event }) => {
                const samePerson = event.user === context.user;
                const dismissed = [
                    ...new Set([
                        ...context.store().read(event.user),
                        ...(samePerson ? context.dismissed : []),
                    ]),
                ];
                return {
                    user: event.user,
                    loaded: event.notifications,
                    dismissed,
                    last: samePerson ? context.last : undefined,
                    shown: event.notifications.filter(
                        (notification) => !dismissed.includes(dismissalKey(notification)),
                    ),
                };
            }),
        },
    },
    states: {
        empty: {},
        showing: {
            always: { guard: 'isEmpty', target: 'empty' },
            on: {
                dismiss: {
                    actions: [
                        { type: 'remember', params: ({ event }) => event },
                        emit(({ context, event }) => ({
                            type: 'focus.requested' as const,
                            index: context.shown.findIndex(
                                (notification) => dismissalKey(notification) === event.key,
                            ),
                        })),
                        assign(({ context, event }) => ({
                            dismissed: [...context.dismissed, event.key],
                            last: context.shown.find(
                                (notification) => dismissalKey(notification) === event.key,
                            ),
                            shown: context.shown.filter(
                                (notification) => dismissalKey(notification) !== event.key,
                            ),
                        })),
                    ],
                },
            },
        },
    },
});

export type DismissalsMachine = typeof dismissalsMachine;
