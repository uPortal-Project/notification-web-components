import { describe, expect, it } from 'vite-plus/test';
import { createActor, fromPromise, waitFor } from 'xstate';
import type { Notification, NotificationRequest } from '../../../src/lib/notifications-api';
import { needsAnswer, notificationModalMachine } from './notification-modal.machine';

const REQUEST: NotificationRequest = {
    notificationApiUrl: '/notifications',
    userInfoApiUrl: '/userinfo',
    debug: false,
    credentials: 'include',
};
const NEWS: Notification = { id: 'news' };
const QUESTION: Notification = { id: 'question', availableActions: [{ label: 'Yes' }] };

function start(answer: () => Promise<readonly Notification[]>) {
    const requested: NotificationRequest[] = [];
    const reported: unknown[] = [];
    const actor = createActor(
        notificationModalMachine.provide({
            actors: {
                fetchNotifications: fromPromise(({ input }: { input: NotificationRequest }) => {
                    requested.push(input);
                    return answer().then((notifications) => ({ user: 'pat', notifications }));
                }),
            },
            actions: {
                report: (_, { error }) => {
                    reported.push(error);
                },
            },
        }),
        { input: { request: REQUEST } },
    );
    actor.start();
    const settled = waitFor(actor, (snapshot) => !snapshot.matches('loading'));
    return { actor, requested, reported, settled };
}

describe('notificationModalMachine', () => {
    it('shows the notifications in turn', async () => {
        const { actor, settled } = start(() => Promise.resolve([NEWS, QUESTION]));
        expect((await settled).value).toBe('showing');
        expect(actor.getSnapshot().can({ type: 'answer' })).toBe(false);
        actor.send({ type: 'dismiss' });
        expect(actor.getSnapshot().value).toBe('showing');
        expect(actor.getSnapshot().context.queue).toEqual([QUESTION]);
        actor.send({ type: 'answer' });
        expect(actor.getSnapshot().value).toBe('done');
        expect(actor.getSnapshot().context.queue).toEqual([]);
    });

    it('does not dismiss a notification with actions', async () => {
        const { actor, settled } = start(() => Promise.resolve([QUESTION]));
        await settled;
        expect(actor.getSnapshot().can({ type: 'dismiss' })).toBe(false);
        actor.send({ type: 'dismiss' });
        expect(actor.getSnapshot().context.queue).toEqual([QUESTION]);
    });

    it('is done without notifications', async () => {
        expect((await start(() => Promise.resolve([])).settled).value).toBe('done');
    });

    it('is done after a failure, and reports it', async () => {
        const error = new Error('500');
        const { reported, settled } = start(() => Promise.reject(error));
        expect((await settled).value).toBe('done');
        expect(reported).toEqual([error]);
    });

    it('starts over for another request', async () => {
        const { actor, requested, settled } = start(() => Promise.resolve([NEWS]));
        await settled;
        const request = { ...REQUEST, filter: 'minPriority=3' };
        actor.send({ type: 'request.changed', request });
        expect(actor.getSnapshot().value).toBe('loading');
        expect(actor.getSnapshot().context.queue).toEqual([]);
        expect(requested).toEqual([REQUEST, request]);
    });
});

describe('needsAnswer', () => {
    it('is about the actions', () => {
        expect(needsAnswer(QUESTION)).toBe(true);
        expect(needsAnswer({ availableActions: [] })).toBe(false);
        expect(needsAnswer(NEWS)).toBe(false);
        expect(needsAnswer(undefined)).toBe(false);
    });
});
