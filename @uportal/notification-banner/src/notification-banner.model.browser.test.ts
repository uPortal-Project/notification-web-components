/**
 * Model-based tests: @xstate/graph walks the machine of the dismissals, and the real
 * `<notification-banner dismissible>` replays every simple path.
 */
import { getSimplePaths, type StatePath } from '@xstate/graph';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { userEvent } from 'vite-plus/test/browser';
import type { SnapshotFrom } from 'xstate';
import { axeViolations } from '../../../src/test-support/axe';
import { FetchStub, json, NOTIFICATIONS } from '../../../src/test-support/fetch-stub';
import { cleanupFixtures, fixture } from '../../../src/test-support/fixture';
import { find, findAll, textOf } from '../../../src/test-support/shadow';
import {
    dismissalsMachine,
    type DismissalsEvent,
    type DismissalsMachine,
} from './dismissals.machine';
import './notification-banner';
import type { NotificationBanner } from './notification-banner';

type Snapshot = SnapshotFrom<DismissalsMachine>;
type Path = StatePath<Snapshot, DismissalsEvent>;

const NEWS = ['a', 'b', 'c'].map((id) => ({ id, title: `News ${id}` }));

const EVENTS: DismissalsEvent[] = [
    { type: 'loaded', user: '', notifications: NEWS },
    ...NEWS.map(({ id }) => ({ type: 'dismiss' as const, key: id })),
];

/** Shown first, so that a path loads the notifications once and then dismisses them. */
function serialize({ value, context }: Snapshot): string {
    return JSON.stringify([value, context.shown.map(({ id }) => id), context.last?.id]);
}

function expectRendered(element: NotificationBanner, { context }: Snapshot): void {
    expect(findAll(element, 'h4').map(textOf)).toEqual(context.shown.map(({ title }) => title));
    expect(findAll(element, 'button').map((button) => button.ariaLabel)).toEqual(
        context.shown.map(({ title }) => `Dismiss: ${title}`),
    );
    expect(textOf(find(element, '[role="status"]'))).toBe(
        context.last === undefined ? '' : `Dismissed: ${context.last.title}`,
    );
}

afterEach(() => {
    cleanupFixtures();
    sessionStorage.clear();
});

describe('notification-banner model: simple paths', () => {
    const paths: Path[] = getSimplePaths(dismissalsMachine, {
        input: { store: { read: () => [], write: () => undefined } },
        events: ({ value, context }) =>
            value === 'empty'
                ? EVENTS.filter(({ type }) => type === 'loaded' && context.last === undefined)
                : EVENTS.filter(
                      (event) =>
                          event.type === 'dismiss' &&
                          context.shown.some(({ id }) => id === event.key),
                  ),
        serializeState: serialize,
    });

    it('reaches every state of the machine', () => {
        expect(new Set(paths.map(({ state }) => state.value))).toEqual(
            new Set(['empty', 'showing']),
        );
    });

    it.each(
        paths.map((path) => {
            const events = path.steps
                .slice(1)
                .map(({ event }) => (event.type === 'dismiss' ? event.key : event.type));
            return [`${serialize(path.state)} after ${events.join(' > ')}`, path] as const;
        }),
    )('renders %s', async (_name, path) => {
        const { promise, resolve } = Promise.withResolvers<Response>();
        new FetchStub().on(NOTIFICATIONS, () => promise);
        const element = await fixture<NotificationBanner>(
            '<notification-banner dismissible></notification-banner>',
        );
        const [initial, ...steps] = path.steps;
        expectRendered(element, initial?.state ?? path.state);
        await steps.reduce(async (previous, { event, state }) => {
            await previous;
            if (event.type === 'loaded') {
                resolve(json(event.notifications));
            } else {
                await userEvent.click(find(element, `[aria-label="Dismiss: News ${event.key}"]`));
            }
            await vi.waitFor(() => {
                expectRendered(element, state);
            });
        }, Promise.resolve());
        expect(await axeViolations(element)).toEqual([]);
    });
});
