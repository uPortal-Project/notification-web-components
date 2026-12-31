/**
 * Model-based tests: @xstate/graph walks the notifications machine, and the real
 * `<notification-list>`, which shows each of its states, replays every path.
 */
import { getShortestPaths, type StatePath } from '@xstate/graph';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import type { SnapshotFrom } from 'xstate';
import {
    NotAuthorizedError,
    type FetchedNotifications,
    type Notification,
    type NotificationRequest,
} from '../../../src/lib/notifications-api';
import {
    notificationsMachine,
    type NotificationsEvent,
    type NotificationsMachine,
} from '../../../src/lib/notifications.machine';
import { axeViolations } from '../../../src/test-support/axe';
import { FetchStub, json, TOKEN, USER_INFO } from '../../../src/test-support/fetch-stub';
import { cleanupFixtures, fixture } from '../../../src/test-support/fixture';
import { find, findAll, textOf } from '../../../src/test-support/shadow';
import './notification-list';
import type { NotificationList } from './notification-list';

type Snapshot = SnapshotFrom<NotificationsMachine>;
type Path = StatePath<Snapshot, NotificationsEvent>;

const FIRST: NotificationRequest = {
    notificationApiUrl: '/first',
    userInfoApiUrl: USER_INFO,
    debug: false,
    credentials: 'same-origin',
};
const NEWS: readonly Notification[] = [{ id: 'a', title: 'News' }];

/** The events the traversal tries. The outcomes of the request are replayed as responses. */
const EVENTS = [
    { type: 'xstate.done.actor.fetchNotifications', output: { user: '', notifications: NEWS } },
    { type: 'xstate.done.actor.fetchNotifications', output: { user: '', notifications: [] } },
    { type: 'xstate.error.actor.fetchNotifications', error: new Error('500') },
    { type: 'xstate.error.actor.fetchNotifications', error: new NotAuthorizedError('No token') },
    { type: 'request.changed', request: { ...FIRST, notificationApiUrl: '/second' } },
] as unknown as NotificationsEvent[];

function serialize({ value, context }: Snapshot): string {
    return JSON.stringify([
        value,
        context.request.notificationApiUrl,
        context.notifications.length,
    ]);
}

/** Holds the requests of the element until a step answers them. */
class Portal {
    readonly #waiting: { url: string; resolve: (response: Response) => void }[] = [];

    constructor(server: FetchStub) {
        for (const url of [USER_INFO, '/first', '/second']) {
            server.on(url, () => {
                const { promise, resolve } = Promise.withResolvers<Response>();
                this.#waiting.push({ url, resolve });
                return promise;
            });
        }
    }

    async answer(isExpected: (url: string) => boolean, response: Response): Promise<void> {
        const request = await vi.waitFor(() => {
            const last = this.#waiting.at(-1);
            if (last === undefined || !isExpected(last.url)) {
                throw new Error('no such request');
            }
            return last;
        });
        request.resolve(response);
    }
}

const isUserInfo = (url: string) => url === USER_INFO;

async function replay(element: NotificationList, portal: Portal, event: NotificationsEvent) {
    if (event.type === 'request.changed') {
        element.notificationApiUrl = event.request.notificationApiUrl;
        await element.updateComplete;
        return;
    }
    const { output, error } = event as unknown as {
        output?: FetchedNotifications;
        error?: Error;
    };
    if (error instanceof NotAuthorizedError) {
        await portal.answer(isUserInfo, new Response('', { status: 401 }));
        return;
    }
    await portal.answer(isUserInfo, new Response(TOKEN));
    await portal.answer(
        (url) => !isUserInfo(url),
        error === undefined ? json(output?.notifications) : new Response('', { status: 500 }),
    );
}

function expectRendered(element: NotificationList, snapshot: Snapshot): void {
    const { notifications } = snapshot.context;
    expect(find(element, '.notification-list-container').getAttribute('aria-busy')).toBe(
        snapshot.matches('loading') ? 'true' : null,
    );
    expect(findAll(element, 'h4').map(textOf)).toEqual(notifications.map(({ title }) => title));
    expect(textOf(find(element, '[role="status"]'))).toBe(
        snapshot.matches({ settled: 'ready' }) && notifications.length === 0
            ? 'No results found.'
            : '',
    );
    expect(textOf(find(element, '[role="alert"]'))).toBe(
        snapshot.matches({ settled: { failed: 'authorization' } })
            ? 'There was a problem authorizing this request.'
            : snapshot.matches({ settled: { failed: 'request' } })
              ? 'There was a problem retrieving notifications.'
              : '',
    );
}

let server: FetchStub;

beforeEach(() => {
    server = new FetchStub();
    vi.spyOn(console, 'error').mockReturnValue();
});

afterEach(() => {
    cleanupFixtures();
    vi.restoreAllMocks();
});

describe('notification-list model: shortest paths', () => {
    const paths: Path[] = getShortestPaths(notificationsMachine, {
        input: { request: FIRST },
        events: EVENTS,
        serializeState: serialize,
    });

    it('reaches every state of the machine', () => {
        const values = new Set(paths.map(({ state }) => JSON.stringify(state.value)));
        expect([...values].toSorted()).toEqual([
            '"loading"',
            '{"settled":"ready"}',
            '{"settled":{"failed":"authorization"}}',
            '{"settled":{"failed":"request"}}',
        ]);
    });

    it.each(paths.map((path) => [serialize(path.state), path] as const))(
        'renders %s',
        async (_name, path) => {
            const portal = new Portal(server);
            const element = await fixture<NotificationList>(
                '<notification-list notification-api-url="/first"></notification-list>',
            );
            const [initial, ...steps] = path.steps;
            expectRendered(element, initial?.state ?? path.state);
            await steps.reduce(async (previous, { event, state }) => {
                await previous;
                await replay(element, portal, event);
                await vi.waitFor(() => {
                    expectRendered(element, state);
                });
            }, Promise.resolve());
            expect(await axeViolations(element)).toEqual([]);
        },
    );
});
