/**
 * Model-based tests: @xstate/graph walks the modal's machine, and the real `<notification-modal>`
 * replays every simple path with the user's keyboard and mouse.
 */
import { getSimplePaths, type StatePath } from '@xstate/graph';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { userEvent } from 'vite-plus/test/browser';
import type { SnapshotFrom } from 'xstate';
import type { FetchedNotifications, Notification } from '../../../src/lib/notifications-api';
import { axeViolations } from '../../../src/test-support/axe';
import { FetchStub, json, NOTIFICATIONS, USER_INFO } from '../../../src/test-support/fetch-stub';
import { cleanupFixtures, fixture } from '../../../src/test-support/fixture';
import { find, findAll, textOf } from '../../../src/test-support/shadow';
import './notification-modal';
import type { NotificationModal } from './notification-modal';
import {
    needsAnswer,
    notificationModalMachine,
    type NotificationModalEvent,
    type NotificationModalMachine,
} from './notification-modal.machine';

type Snapshot = SnapshotFrom<NotificationModalMachine>;
type Path = StatePath<Snapshot, NotificationModalEvent>;

const NEWS: Notification = { id: 'news', title: 'News', body: 'Snow day' };
const QUESTION: Notification = {
    id: 'question',
    title: 'Question',
    availableActions: [{ id: 'yes', label: 'Yes', apiUrl: '/yes' }],
};
const DONE = 'xstate.done.actor.fetchNotifications';

const EVENTS = [
    {
        type: DONE,
        output: { user: '', notifications: [NEWS, QUESTION, { ...NEWS, title: 'Last' }] },
    },
    { type: DONE, output: { user: '', notifications: [QUESTION, NEWS] } },
    { type: DONE, output: { user: '', notifications: [] } },
    { type: 'xstate.error.actor.fetchNotifications', error: new Error('500') },
    { type: 'dismiss' },
    { type: 'answer' },
] as unknown as NotificationModalEvent[];

function serialize({ value, context }: Snapshot): string {
    return JSON.stringify([value, context.queue.map(({ title }) => title)]);
}

async function replay(
    element: NotificationModal,
    respond: (response: Response) => void,
    event: NotificationModalEvent,
): Promise<void> {
    if (event.type === 'dismiss') {
        await userEvent.keyboard('{Escape}');
    } else if (event.type === 'answer') {
        await userEvent.click(find(element, '.action'));
    } else {
        const { output } = event as unknown as { output?: FetchedNotifications };
        respond(
            output === undefined ? new Response('', { status: 500 }) : json(output.notifications),
        );
    }
}

function expectRendered(element: NotificationModal, { context, value }: Snapshot): void {
    const [current] = context.queue;
    const dialog = find<HTMLDialogElement>(element, 'dialog');
    expect(dialog.matches(':modal')).toBe(value === 'showing');
    expect(findAll(element, 'h2').map(textOf)).toEqual(
        current === undefined ? [] : [current.title],
    );
    if (current !== undefined) {
        expect(findAll(element, 'button').map((b) => b.ariaLabel ?? textOf(b))).toEqual(
            needsAnswer(current) ? ['Yes'] : ['Close'],
        );
        expect(element.shadowRoot?.activeElement).toBe(find(element, 'h2'));
    }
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

describe('notification-modal model: simple paths', () => {
    const paths: Path[] = getSimplePaths(notificationModalMachine, {
        input: {
            request: {
                notificationApiUrl: NOTIFICATIONS,
                userInfoApiUrl: USER_INFO,
                debug: false,
                credentials: 'include',
            },
        },
        // The outcomes of the request happen once; only the user's events apply after them
        events: (snapshot) => EVENTS.filter((event) => snapshot.can(event)),
        serializeState: serialize,
    });

    it('reaches every state of the machine', () => {
        const values = new Set(paths.map(({ state }) => state.value));
        expect([...values].toSorted()).toEqual(['done', 'loading', 'showing']);
    });

    it.each(
        paths.map((path) => {
            const events = path.steps.slice(1).map(({ event }) => event.type);
            return [`${serialize(path.state)} after ${events.join(' > ')}`, path] as const;
        }),
    )('renders %s', async (_name, path) => {
        const { promise, resolve } = Promise.withResolvers<Response>();
        server.on(NOTIFICATIONS, () => promise);
        const element = await fixture<NotificationModal>(
            '<notification-modal></notification-modal>',
        );
        const [initial, ...steps] = path.steps;
        expectRendered(element, initial?.state ?? path.state);
        await steps.reduce(async (previous, { event, state }) => {
            await previous;
            await replay(element, resolve, event);
            await vi.waitFor(() => {
                expectRendered(element, state);
            });
        }, Promise.resolve());
        expect(await axeViolations(element)).toEqual([]);
    });
});
