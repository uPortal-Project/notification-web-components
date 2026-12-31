import { describe, expect, it } from 'vite-plus/test';
import { createActor } from 'xstate';
import type { DismissalStore } from './dismissals';
import { dismissalsMachine } from './dismissals.machine';

const A = { id: 'a', title: 'A' };
const B = { id: 'b', title: 'B' };

function start(kept: Record<string, readonly string[]> = {}) {
    const store: DismissalStore = {
        read: (user) => kept[user] ?? [],
        write: (user, keys) => {
            kept[user] = keys;
        },
    };
    const actor = createActor(dismissalsMachine, { input: { store } });
    actor.start();
    return { actor, kept };
}

describe('dismissalsMachine', () => {
    it('shows what the person has not dismissed', () => {
        const { actor } = start({ pat: ['a'] });
        expect(actor.getSnapshot().value).toBe('empty');
        actor.send({ type: 'loaded', user: 'pat', notifications: [A, B] });
        expect(actor.getSnapshot().value).toBe('showing');
        expect(actor.getSnapshot().context.shown).toEqual([B]);
        actor.send({ type: 'loaded', user: 'sam', notifications: [A, B] });
        expect(actor.getSnapshot().context.shown).toEqual([A, B]);
        actor.send({ type: 'loaded', user: 'pat', notifications: [A] });
        expect(actor.getSnapshot().value).toBe('empty');
    });

    it('remembers a dismissal that the store cannot keep, for the same person', () => {
        const store: DismissalStore = { read: () => [], write: () => undefined };
        const actor = createActor(dismissalsMachine, { input: { store } });
        actor.start();
        const answer = { type: 'loaded', notifications: [A, B] } as const;
        actor.send({ ...answer, user: 'pat' });
        actor.send({ type: 'dismiss', key: 'a' });
        actor.send({ ...answer, user: 'pat' });
        expect(actor.getSnapshot().context).toMatchObject({ shown: [B], last: A });
        actor.send({ ...answer, user: 'sam' });
        expect(actor.getSnapshot().context).toMatchObject({ shown: [A, B], last: undefined });
    });

    it('dismisses, and keeps it for that person with what was kept before', () => {
        const { actor, kept } = start({ pat: ['old'], sam: ['a'] });
        actor.send({ type: 'loaded', user: 'pat', notifications: [A, B] });
        actor.send({ type: 'dismiss', key: 'a' });
        expect(actor.getSnapshot().context).toMatchObject({ shown: [B], last: A });
        actor.send({ type: 'dismiss', key: 'b' });
        expect(actor.getSnapshot().value).toBe('empty');
        // Each key once, however often the notifications are loaded again
        actor.send({ type: 'loaded', user: 'pat', notifications: [A, B] });
        actor.send({ type: 'loaded', user: 'pat', notifications: [A, B] });
        expect(actor.getSnapshot().context.dismissed).toEqual(['old', 'a', 'b']);
        expect(kept).toEqual({ pat: ['old', 'a', 'b'], sam: ['a'] });
    });
});
