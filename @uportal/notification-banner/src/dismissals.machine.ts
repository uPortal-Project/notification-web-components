import { assign, setup } from 'xstate';
import type { Notification } from '../../../src/lib/notifications-api';
import { dismissalKey, type DismissalStore } from './dismissals';

export type DismissalsEvent =
    /** An answer of the API. */
    | {
          readonly type: 'loaded';
          readonly user: string;
          readonly notifications: readonly Notification[];
      }
    | { readonly type: 'dismiss'; readonly key: string };

interface DismissalsContext {
    readonly store: DismissalStore;
    readonly user: string;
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
    },
    actions: {
        remember: ({ context }, { key }: { readonly key: string }) => {
            const { store, user } = context;
            store.write(user, [...new Set([...store.read(user), key])]);
        },
    },
    guards: {
        isEmpty: ({ context }) => context.shown.length === 0,
    },
}).createMachine({
    id: 'dismissals',
    context: ({ input }) => ({
        store: input.store,
        user: '',
        dismissed: [],
        shown: [],
        last: undefined,
    }),
    initial: 'empty',
    on: {
        loaded: {
            target: '.showing',
            actions: assign(({ context, event }) => {
                const samePerson = event.user === context.user;
                const dismissed = [
                    ...new Set([
                        ...context.store.read(event.user),
                        ...(samePerson ? context.dismissed : []),
                    ]),
                ];
                return {
                    user: event.user,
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
