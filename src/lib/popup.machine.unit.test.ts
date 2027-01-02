import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { createActor } from 'xstate';
import { popupMachine } from './popup.machine';

let page: EventTarget;
let browserWindow: EventTarget;

beforeEach(() => {
    page = new EventTarget();
    browserWindow = new EventTarget();
    vi.stubGlobal('document', page);
    vi.stubGlobal('window', browserWindow);
});

afterEach(() => {
    vi.restoreAllMocks();
});

/** The machine with a host that logs what it is told to do. */
function start({ outside = true } = {}) {
    const log: string[] = [];
    const host = { outside };
    const actor = createActor(
        popupMachine.provide({
            actions: {
                focusButton: () => log.push('button'),
                focusItem: (_, { index }) => log.push(`item ${index}`),
                keepInWindow: () => log.push('place'),
                post: (_, { address, target }) => log.push(`post ${address} ${target}`),
            },
            guards: { isOutside: () => host.outside },
        }),
    );
    actor.on('item.focus.requested', ({ index }) => log.push(`after the render: item ${index}`));
    actor.start();
    /** What the host was told since the last time. */
    const done = () => log.splice(0);
    const openKey = () => actor.getSnapshot().context.openKey;
    return { actor, host, done, openKey };
}

describe('popupMachine', () => {
    it('opens one popup at a time, and closes it with its button', () => {
        const { actor, openKey } = start();
        actor.send({ type: 'toggle', key: 'a' });
        expect(actor.getSnapshot().value).toBe('open');
        expect(openKey()).toBe('a');
        actor.send({ type: 'toggle', key: 'b' });
        expect(openKey()).toBe('b');
        actor.send({ type: 'open', key: 'c', focus: 'last' });
        expect(openKey()).toBe('c');
        actor.send({ type: 'toggle', key: 'c' });
        expect(actor.getSnapshot().value).toBe('closed');
        expect(openKey()).toBeUndefined();
    });

    it.each([
        ['first', 'after the render: item 0'],
        ['last', 'after the render: item -1'],
    ] as const)('asks for the focus on the %s item', (focus, request) => {
        const { actor, done } = start();
        actor.send({ type: 'open', key: 'a', focus });
        expect(done()).toEqual([request]);
        actor.send({ type: 'toggle', key: 'b', focus });
        expect(done()).toEqual([request]);
    });

    it('leaves the focus on the button for a pointer', () => {
        const { actor, done } = start();
        actor.send({ type: 'toggle', key: 'a' });
        expect(done()).toEqual([]);
        actor.send({ type: 'move', index: 2 });
        expect(done()).toEqual(['item 2']);
    });

    it('gives the focus back only when asked to', () => {
        const { actor, done } = start();
        actor.send({ type: 'toggle', key: 'a' });
        actor.send({ type: 'close' });
        expect(done()).toEqual([]);
        actor.send({ type: 'toggle', key: 'a' });
        actor.send({ type: 'close', returnFocus: true });
        expect(done()).toEqual(['button']);
        expect(actor.getSnapshot().value).toBe('closed');
    });

    it('closes and posts to the address of the item', () => {
        const { actor, done } = start();
        const choice = { type: 'choose', address: '/read' } as const;
        actor.send({ type: 'toggle', key: 'a' });
        actor.send({ ...choice, target: '_self' });
        expect(done()).toEqual(['post /read _self']);
        expect(actor.getSnapshot().value).toBe('closed');
        actor.send({ ...choice, target: '_self' });
        expect(done()).toEqual([]);
        actor.send({ type: 'toggle', key: 'a' });
        actor.send({ ...choice, target: '_blank', returnFocus: true });
        expect(done()).toEqual(['button', 'post /read _blank']);
    });

    it('listens to the page while it is open', () => {
        const removed = [page, browserWindow].map((target) =>
            vi.spyOn(target, 'removeEventListener'),
        );
        const { actor, host, done } = start({ outside: false });
        browserWindow.dispatchEvent(new Event('resize'));
        expect(done()).toEqual([]);
        actor.send({ type: 'toggle', key: 'a' });
        browserWindow.dispatchEvent(new Event('resize'));
        expect(done()).toEqual(['place']);
        page.dispatchEvent(new Event('pointerdown'));
        expect(actor.getSnapshot().value).toBe('open');
        host.outside = true;
        page.dispatchEvent(new Event('pointerdown'));
        expect(actor.getSnapshot().value).toBe('closed');
        for (const spy of removed) {
            expect(spy).toHaveBeenCalledOnce();
        }
        browserWindow.dispatchEvent(new Event('resize'));
        expect(done()).toEqual([]);
    });

    it('needs no host for its states', () => {
        const actor = createActor(popupMachine).start();
        actor.send({ type: 'open', key: 'a', focus: 'first' });
        actor.send({ type: 'move', index: 1 });
        page.dispatchEvent(new Event('pointerdown'));
        browserWindow.dispatchEvent(new Event('resize'));
        expect(actor.getSnapshot().value).toBe('open');
        actor.send({ type: 'close', returnFocus: true });
        expect(actor.getSnapshot().value).toBe('closed');
    });
});
