import { assign, setup } from 'xstate';
import { reportError } from '../../../src/lib/notifications.machine';

export type NotificationListEvent =
    /** The host's property and the query string of the page, at every update. */
    | { readonly type: 'input.changed'; readonly colorMap: string; readonly search: string }
    | { readonly type: 'image.failed'; readonly image: string };

type Colors = Readonly<Record<string, unknown>>;

interface NotificationListContext {
    readonly colorMap: string;
    readonly search: string;
    /** The color of the placeholder for an image, by category. */
    readonly colors: Colors;
    /** The id of the notification to highlight, or nothing. */
    readonly highlighted: string;
    /** The images that failed to load, which a placeholder replaces. */
    readonly brokenImages: readonly string[];
}

const DEFAULT_COLORS: Colors = {
    Announcement: '#6649bb',
    Holds: '#487df9',
    'To-Do': '#c85a89',
};

function parseColors(colorMap: string): { readonly colors: Colors; readonly error?: unknown } {
    try {
        const colors: unknown = JSON.parse(colorMap);
        return { colors: { ...DEFAULT_COLORS, ...(typeof colors === 'object' ? colors : {}) } };
    } catch (error) {
        return { colors: DEFAULT_COLORS, error };
    }
}

/** The portal redirects ?highlight= to the page's own parameter, pP_highlight. */
function highlightedIn(search: string): string {
    const query = new URLSearchParams(search);
    return query.get('highlight') ?? query.get('pP_highlight') ?? '';
}

/**
 * What the list shows besides the notifications themselves, which come from
 * notifications.machine.ts. It has one state, as nothing here depends on what came before.
 */
export const notificationListMachine = setup({
    // oxlint-disable-next-line typescript/no-unnecessary-type-assertion, typescript/no-unsafe-type-assertion -- XState reads the machine's types from it
    types: {} as { context: NotificationListContext; events: NotificationListEvent },
    actions: {
        reportColorMap: (_, { colorMap }: { readonly colorMap: string }) => {
            const { error } = parseColors(colorMap);
            if (error !== undefined) {
                reportError(error);
            }
        },
    },
    guards: {
        isNewColorMap: ({ context }, { colorMap }: { readonly colorMap: string }) =>
            colorMap !== context.colorMap,
        isNewSearch: ({ context }, { search }: { readonly search: string }) =>
            search !== context.search,
    },
}).createMachine({
    id: 'notification-list',
    context: {
        colorMap: '{}',
        search: '',
        colors: DEFAULT_COLORS,
        highlighted: '',
        brokenImages: [],
    },
    on: {
        'input.changed': [
            {
                guard: { type: 'isNewColorMap', params: ({ event }) => event },
                actions: [
                    { type: 'reportColorMap', params: ({ event }) => event },
                    assign(({ event: { colorMap, search } }) => ({
                        colorMap,
                        search,
                        colors: parseColors(colorMap).colors,
                        highlighted: highlightedIn(search),
                    })),
                ],
            },
            {
                guard: { type: 'isNewSearch', params: ({ event }) => event },
                actions: assign(({ event: { search } }) => ({
                    search,
                    highlighted: highlightedIn(search),
                })),
            },
        ],
        'image.failed': {
            actions: assign(({ context, event }) => ({
                brokenImages: [...new Set([...context.brokenImages, event.image])],
            })),
        },
    },
});

export type NotificationListMachine = typeof notificationListMachine;
