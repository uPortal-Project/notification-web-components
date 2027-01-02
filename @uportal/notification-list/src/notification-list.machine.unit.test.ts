import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { createActor } from 'xstate';
import { notificationListMachine } from './notification-list.machine';

function start() {
    const actor = createActor(notificationListMachine).start();
    const input = (colorMap: string, search = '') => {
        actor.send({ type: 'input.changed', colorMap, search });
        return actor.getSnapshot().context;
    };
    return { actor, input };
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('notificationListMachine', () => {
    it('adds the colors of the page to its own', () => {
        const { input } = start();
        expect(input('{"Holds": "red", "Parking": "blue"}').colors).toEqual({
            Announcement: '#6649bb',
            Holds: 'red',
            'To-Do': '#c85a89',
            Parking: 'blue',
        });
        expect(Object.keys(input('{}').colors)).toHaveLength(3);
        expect(Object.keys(input('"text"').colors)).toHaveLength(3);
    });

    it('reports colors that it cannot read, once', () => {
        const error = vi.spyOn(console, 'error').mockReturnValue();
        const { input } = start();
        expect(Object.keys(input('{').colors)).toHaveLength(3);
        input('{');
        input('{', '?highlight=a');
        expect(error).toHaveBeenCalledOnce();
    });

    it.each([
        ['?highlight=a%20b', 'a b'],
        ['?pP_highlight=c', 'c'],
        ['?highlight=a&pP_highlight=c', 'a'],
        ['?other=a', ''],
    ])('finds the notification to highlight in %s', (search, id) => {
        expect(start().input('{}', search).highlighted).toBe(id);
        expect(start().input('{"Holds": "red"}', search).highlighted).toBe(id);
    });

    it('keeps its snapshot while nothing changes', () => {
        const { actor, input } = start();
        input('{"Holds": "red"}', '?highlight=a');
        const before = actor.getSnapshot();
        input('{"Holds": "red"}', '?highlight=a');
        expect(actor.getSnapshot()).toBe(before);
    });

    it('remembers each image that failed once', () => {
        const { actor } = start();
        for (const image of ['/a.png', '/b.png', '/a.png']) {
            actor.send({ type: 'image.failed', image });
        }
        expect(actor.getSnapshot().context.brokenImages).toEqual(['/a.png', '/b.png']);
    });
});
