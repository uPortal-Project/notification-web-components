import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { createActor, fromPromise, waitFor } from 'xstate';
import {
    NotAuthorizedError,
    type Notification,
    type NotificationRequest,
} from './notifications-api';
import { notificationsMachine } from './notifications.machine';

const REQUEST: NotificationRequest = {
    notificationApiUrl: '/notifications',
    userInfoApiUrl: '/userinfo',
    debug: false,
    credentials: 'same-origin',
};

type Answer = () => Promise<readonly Notification[]>;

/** Starts the machine with answers for its requests, in order; more requests stay pending. */
function start(answers: Answer[], refreshMs?: number) {
    const requested: NotificationRequest[] = [];
    const reported: unknown[] = [];
    const machine = notificationsMachine.provide({
        actors: {
            fetchNotifications: fromPromise(({ input }: { input: NotificationRequest }) => {
                requested.push(input);
                return (
                    answers
                        .shift()?.()
                        .then((notifications) => ({ user: 'pat', notifications })) ??
                    new Promise(() => undefined)
                );
            }),
        },
        actions: {
            report: (_, { error }) => {
                reported.push(error);
            },
        },
    });
    const actor = createActor(machine, { input: { request: REQUEST, refreshMs } });
    actor.start();
    return { actor, requested, reported };
}

const settled = (actor: ReturnType<typeof start>['actor']) =>
    waitFor(actor, (snapshot) => snapshot.matches('settled'));

describe('notificationsMachine', () => {
    it('is ready with the notifications', async () => {
        const { actor, requested } = start([() => Promise.resolve([{ id: 'a' }])]);
        expect(actor.getSnapshot().value).toBe('loading');
        const snapshot = await settled(actor);
        expect(snapshot.value).toEqual({ settled: 'ready' });
        expect(snapshot.context.user).toBe('pat');
        expect(snapshot.context.notifications).toEqual([{ id: 'a' }]);
        expect(requested).toEqual([REQUEST]);
    });

    it.each([
        [new Error('500'), 'request'],
        [new NotAuthorizedError('No ID token'), 'authorization'],
    ])('reports %s', async (error, failed) => {
        const { actor, reported } = start([() => Promise.reject(error)]);
        expect((await settled(actor)).value).toEqual({ settled: { failed } });
        expect(reported).toEqual([error]);
    });

    it('starts over for another request, without the notifications of the first', async () => {
        const { actor, requested } = start([() => Promise.resolve([{ id: 'a' }])]);
        await settled(actor);
        const request = { ...REQUEST, filter: 'b' };
        actor.send({ type: 'request.changed', request });
        expect(actor.getSnapshot().value).toBe('loading');
        expect(actor.getSnapshot().context.notifications).toEqual([]);
        expect(requested).toEqual([REQUEST, request]);
        // Also while a request is under way
        actor.send({ type: 'request.changed', request: REQUEST });
        expect(requested).toEqual([REQUEST, request, REQUEST]);
    });

    describe('with a refresh', () => {
        beforeEach(() => {
            vi.useFakeTimers();
        });

        afterEach(() => {
            vi.useRealTimers();
        });

        it('asks again after each answer, and keeps the notifications meanwhile', async () => {
            const { actor, requested } = start(
                [
                    () => Promise.resolve([{ id: 'a' }]),
                    () => Promise.reject(new Error('500')),
                    () => Promise.resolve([{ id: 'b' }]),
                ],
                1000,
            );
            await vi.advanceTimersByTimeAsync(999);
            expect(requested).toHaveLength(1);
            await vi.advanceTimersByTimeAsync(1);
            expect(requested).toHaveLength(2);
            expect(actor.getSnapshot().value).toEqual({ settled: { failed: 'request' } });
            expect(actor.getSnapshot().context.notifications).toEqual([{ id: 'a' }]);
            await vi.advanceTimersByTimeAsync(1000);
            expect(actor.getSnapshot().context.notifications).toEqual([{ id: 'b' }]);
        });

        it('stops with the actor', async () => {
            const { actor, requested } = start([() => Promise.resolve([])], 1000);
            await vi.advanceTimersByTimeAsync(10);
            actor.stop();
            await vi.advanceTimersByTimeAsync(5000);
            expect(requested).toHaveLength(1);
        });

        it.each([undefined, 0, -5, Number.NaN])('asks once with %j', async (refreshMs) => {
            const { requested } = start([() => Promise.resolve([])], refreshMs);
            await vi.advanceTimersByTimeAsync(60_000);
            expect(requested).toHaveLength(1);
        });
    });
});
