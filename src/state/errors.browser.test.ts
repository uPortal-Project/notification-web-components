import { LitElement } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { emit, setup } from 'xstate';
import { ActorController } from './actor-controller';

const failure = new Error('on purpose');
const after = vi.fn();

const machine = setup({
    actions: {
        fail: () => {
            throw failure;
        },
    },
}).createMachine({
    on: {
        go: { actions: [emit({ type: 'first' }), emit({ type: 'second' })] },
        fail: { actions: 'fail' },
    },
});

class FailingElement extends LitElement {
    readonly machine = new ActorController(this, machine, {
        effects: {
            first: () => {
                throw failure;
            },
            second: after,
        },
    });
}
customElements.define('test-failing', FailingElement);

async function show(): Promise<FailingElement> {
    const element = new FailingElement();
    document.body.append(element);
    await element.updateComplete;
    return element;
}

afterEach(() => {
    document.querySelector('test-failing')?.remove();
    vi.restoreAllMocks();
    after.mockClear();
});

describe('ActorController and errors', () => {
    it('logs one in an effect, and goes on with the next effect', async () => {
        const log = vi.spyOn(console, 'error').mockReturnValue();
        const element = await show();
        for (const times of [1, 2]) {
            element.machine.send({ type: 'go' });
            // oxlint-disable-next-line no-await-in-loop -- one render after the other
            await element.updateComplete;
            expect(after).toHaveBeenCalledTimes(times);
        }
        expect(log).toHaveBeenCalledWith('An effect of <test-failing> failed.', failure);
    });

    it('logs one that stops the machine', async () => {
        const log = vi.spyOn(console, 'error').mockReturnValue();
        const element = await show();
        element.machine.send({ type: 'fail' });
        expect(element.machine.snapshot.status).toBe('error');
        expect(log).toHaveBeenCalledExactlyOnceWith(
            'The machine of <test-failing> stopped.',
            failure,
        );
    });
});
