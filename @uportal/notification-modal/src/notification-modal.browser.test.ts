import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { userEvent } from 'vite-plus/test/browser';
import { axeViolations } from '../../../src/test-support/axe';
import {
    FetchStub,
    json,
    NOTIFICATIONS,
    TOKEN,
    USER_INFO,
} from '../../../src/test-support/fetch-stub';
import { cleanupFixtures, fixture } from '../../../src/test-support/fixture';
import { find, findAll, textOf } from '../../../src/test-support/shadow';
import './notification-modal';
import type { NotificationModal } from './notification-modal';

const NEWS = { id: 'news', title: 'Snow <b>day</b>', body: 'Campus is <strong>closed</strong>.' };
const MORE = { id: 'more', title: 'More news' };
const QUESTION = {
    id: 'terms',
    title: 'Accept the terms',
    body: `<form action="/elsewhere"><label>Name <input name="name" value="Pat"></label>
        <input type="hidden" name="submit" value="1"><input type="hidden" name="action" value="2">
        <input type="hidden" name="setAttribute" value="3">
        <input type="hidden" name="remove" value="4"></form>`,
    availableActions: [
        { id: 'yes', label: 'Accept', apiUrl: '/answer/yes' },
        { id: 'no', label: 'Decline', apiUrl: '/answer/no' },
    ],
};

let server: FetchStub;
let submitted: string[];
let before: HTMLButtonElement;

beforeEach(() => {
    server = new FetchStub();
    submitted = [];
    vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(function submit(
        this: HTMLFormElement,
    ) {
        const fields = new URLSearchParams(new FormData(this) as unknown as URLSearchParams);
        submitted.push(
            [
                Element.prototype.getAttribute.call(this, 'method'),
                Element.prototype.getAttribute.call(this, 'action'),
                fields,
            ].join(' '),
        );
    });
    before = document.createElement('button');
    before.textContent = 'In the page';
    document.body.prepend(before);
    before.focus();
});

afterEach(() => {
    cleanupFixtures();
    before.remove();
    vi.restoreAllMocks();
});

const dialog = (element: Element) => find<HTMLDialogElement>(element, 'dialog');

async function titled(element: Element, title: string): Promise<void> {
    await vi.waitFor(() => {
        expect(dialog(element).matches(':modal')).toBe(true);
        expect(textOf(find(element, 'h2'))).toBe(title);
        expect(element.shadowRoot?.activeElement).toBe(find(element, 'h2'));
    });
}

async function closed(element: Element): Promise<void> {
    await vi.waitFor(() => {
        expect(dialog(element).open).toBe(false);
    });
}

async function modal(notifications: unknown[]): Promise<NotificationModal> {
    server.on(NOTIFICATIONS, () => json(notifications));
    return fixture<NotificationModal>('<notification-modal></notification-modal>');
}

describe('notification-modal', () => {
    it('shows a notification with its title in text, and is accessible', async () => {
        const element = await modal([NEWS]);
        await titled(element, 'Snow day');
        expect(find(element, 'strong').textContent).toBe('closed');
        expect(dialog(element).getAttribute('aria-labelledby')).toBe('title');
        expect(await axeViolations(element)).toEqual([]);
    });

    it('moves the focus to each notification, then back into the page', async () => {
        const element = await modal([NEWS, MORE]);
        await titled(element, 'Snow day');
        await userEvent.keyboard('{Tab}');
        expect(element.shadowRoot?.activeElement).toBe(find(element, '.close'));
        await userEvent.keyboard('{Enter}');
        await titled(element, 'More news');
        await userEvent.keyboard('{Escape}');
        await closed(element);
        expect(document.activeElement).toBe(before);
    });

    it('closes a notification with Escape, again and again', async () => {
        const element = await modal([NEWS, MORE, NEWS, MORE]);
        await titled(element, 'Snow day');
        await userEvent.keyboard('{Escape}');
        await titled(element, 'More news');
        await userEvent.keyboard('{Escape}');
        await titled(element, 'Snow day');
        await userEvent.keyboard('{Escape}');
        await titled(element, 'More news');
        await userEvent.keyboard('{Escape}');
        await closed(element);
    });

    it('closes a notification with a click on the backdrop, not in the dialog', async () => {
        const element = await modal([NEWS]);
        await titled(element, 'Snow day');
        const click = async (from: Element, to: Element) => {
            from.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
            to.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
            // As browsers do: on the element that both are in
            const target = from === to ? from : dialog(element);
            target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
            await element.updateComplete;
        };
        const text = find(element, '.modal-body');
        await click(text, text);
        expect(dialog(element).open).toBe(true);
        // As when selecting text
        await click(text, dialog(element));
        expect(dialog(element).open).toBe(true);
        await click(dialog(element), text);
        expect(dialog(element).open).toBe(true);
        await click(dialog(element), dialog(element));
        expect(dialog(element).open).toBe(false);
    });

    it('stays until the user answers a notification with actions', async () => {
        const element = await modal([QUESTION]);
        await titled(element, 'Accept the terms');
        expect(await axeViolations(element)).toEqual([]);
        expect(findAll(element, '.close')).toEqual([]);
        await userEvent.keyboard('{Escape}');
        await userEvent.keyboard('{Escape}');
        dialog(element).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        dialog(element).dispatchEvent(new MouseEvent('click', { bubbles: true }));
        const cancel = new Event('cancel', { cancelable: true });
        dialog(element).dispatchEvent(cancel);
        expect(cancel.defaultPrevented).toBe(true);
        await titled(element, 'Accept the terms');
    });

    it('stays when the user closes the picker of a file field', async () => {
        const element = await modal([{ ...NEWS, body: '<input type="file" name="file">' }]);
        await titled(element, 'Snow day');
        find(element, 'input').dispatchEvent(new Event('cancel', { bubbles: true }));
        await element.updateComplete;
        expect(dialog(element).open).toBe(true);
    });

    it('shows a notification without a title or body', async () => {
        const element = await modal([{ title: null, body: null, availableActions: null }]);
        await titled(element, '');
    });

    it('starts at the top of each notification', async () => {
        const body = '<p>A long story.</p>'.repeat(200);
        const element = await modal([
            { ...NEWS, body },
            { ...MORE, body },
        ]);
        await titled(element, 'Snow day');
        dialog(element).scrollTop = 500;
        await userEvent.keyboard('{Escape}');
        await titled(element, 'More news');
        expect(dialog(element).scrollTop).toBe(0);
    });

    it('gives the ID token to another origin only if the page allows it', async () => {
        const url = 'https://api.example.edu/notifications';
        server.on(url, () => json([]));
        const element = await fixture<NotificationModal>(
            `<notification-modal notification-api-url="${url}"></notification-modal>`,
        );
        await vi.waitFor(() => {
            expect(server.urls).toEqual([url]);
        });
        expect(server.requests[0]?.init.headers).not.toHaveProperty('Authorization');
        element.setAttribute('token-origins', 'https://api.example.edu');
        await vi.waitFor(() => {
            expect(server.urls).toEqual([url, USER_INFO, url]);
        });
        expect(server.requests[2]?.init.headers).toHaveProperty('Authorization', `Bearer ${TOKEN}`);
    });

    it('opens again when the browser closes the dialog on its own', async () => {
        const element = await modal([QUESTION]);
        await titled(element, 'Accept the terms');
        dialog(element).close();
        await titled(element, 'Accept the terms');
    });

    it('sends the fields with the answer, and starts the next notification afresh', async () => {
        const element = await modal([QUESTION, { ...QUESTION, title: 'Again' }]);
        await titled(element, 'Accept the terms');
        await userEvent.fill(find<HTMLInputElement>(element, 'input'), 'Sam');
        await userEvent.click(find(element, '.action'));
        await titled(element, 'Again');
        const { url, init } = server.requests.at(-1) ?? {};
        expect(url).toBe('/answer/yes');
        expect(init).toMatchObject({ method: 'POST', mode: 'same-origin' });
        expect(Object.fromEntries((init as { body: FormData }).body)).toEqual({
            name: 'Sam',
            submit: '1',
            action: '2',
            setAttribute: '3',
            remove: '4',
        });
        expect(find<HTMLInputElement>(element, 'input').value).toBe('Pat');
        expect(submitted).toEqual([]);
    });

    it('does not send the form when the user presses Enter in a field', async () => {
        const element = await modal([QUESTION]);
        await titled(element, 'Accept the terms');
        const submit = new Promise<boolean>((resolve) => {
            find(element, 'form').addEventListener('submit', (event) => {
                setTimeout(() => {
                    resolve(event.defaultPrevented);
                });
            });
        });
        await userEvent.click(find(element, 'input'));
        await userEvent.keyboard('{Enter}');
        expect(await submit).toBe(true);
    });

    it('goes to the answer of a notification that redirects', async () => {
        const element = await modal([{ ...QUESTION, redirect: true }]);
        await titled(element, 'Accept the terms');
        await userEvent.click(find(element, '.action:last-child'));
        expect(submitted).toEqual([
            'POST /answer/no name=Pat&submit=1&action=2&setAttribute=3&remove=4',
        ]);
        await closed(element);
    });

    describe.each(['the cleaner of the browser', 'DOMPurify'])('with %s', (cleaner) => {
        // A form hides its own properties behind fields with these names
        const names =
            'action method target elements submit getAttribute setAttribute attributes'.split(' ');
        const question = {
            ...QUESTION,
            body: names.map((name) => `<input name="${name}" value="1">`).join(''),
        };
        const sent = Object.fromEntries(names.map((name) => [name, '1']));

        beforeEach(() => {
            if (cleaner === 'DOMPurify') {
                vi.stubGlobal('Sanitizer', undefined);
            }
        });

        // Not with userEvent, which reads the form by these names itself
        it('sends fields with any name to the address of the action', async () => {
            const element = await modal([question, NEWS]);
            await titled(element, 'Accept the terms');
            find(element, '.action').click();
            await titled(element, 'Snow day');
            const { url, init } = server.requests.at(-1) ?? {};
            expect(url).toBe('/answer/yes');
            expect(Object.fromEntries((init as { body: FormData }).body)).toEqual(sent);
        });

        it('goes to the address of the action with fields of any name', async () => {
            const element = await modal([{ ...question, redirect: true }]);
            await titled(element, 'Accept the terms');
            find(element, '.action:last-child').click();
            expect(submitted).toEqual([`POST /answer/no ${new URLSearchParams(sent).toString()}`]);
            await closed(element);
        });
    });

    it('reports an answer that it cannot send, and goes on', async () => {
        const error = vi.spyOn(console, 'error').mockReturnValue();
        const element = await modal([
            { ...QUESTION, availableActions: [{ label: 'Run', apiUrl: 'javascript:void 0' }] },
        ]);
        await titled(element, 'Accept the terms');
        await userEvent.click(find(element, '.action'));
        await closed(element);
        expect(error).toHaveBeenCalledOnce();
        expect(server.urls).toEqual([USER_INFO, NOTIFICATIONS]);
    });

    it('stays open after a move in the page', async () => {
        const element = await modal([NEWS]);
        await titled(element, 'Snow day');
        document.body.append(element);
        await titled(element, 'Snow day');
        element.remove();
    });

    it('sends an answer once when it moves in the page before the reply', async () => {
        const { promise, resolve } = Promise.withResolvers<Response>();
        server.on('/answer/yes', () => promise);
        const element = await modal([QUESTION, NEWS]);
        await titled(element, 'Accept the terms');
        await userEvent.click(find(element, '.action'));
        await titled(element, 'Snow day');
        document.body.append(element);
        await titled(element, 'Snow day');
        resolve(json({}));
        expect(server.urls.filter((url) => url === '/answer/yes')).toHaveLength(1);
        element.remove();
    });

    it('does not ask again when the page removes it while it sends an answer', async () => {
        const element = await modal([QUESTION, NEWS]);
        await titled(element, 'Accept the terms');
        const home = element.parentElement;
        server.on('/answer/yes', () => {
            element.remove();
            return json({});
        });
        find(element, '.action').click();
        expect(element.isConnected).toBe(false);
        home?.append(element);
        await titled(element, 'Snow day');
        expect(server.urls.filter((url) => url === '/answer/yes')).toHaveLength(1);
    });

    it('goes on, and logs it, when an answer cannot be sent at all', async () => {
        const error = vi.spyOn(console, 'error').mockReturnValue();
        const element = await modal([QUESTION, NEWS]);
        await titled(element, 'Accept the terms');
        const failure = new Error('no network');
        vi.stubGlobal('fetch', () => {
            throw failure;
        });
        await userEvent.click(find(element, '.action'));
        await titled(element, 'Snow day');
        expect(error).toHaveBeenCalledExactlyOnceWith('The action sendAnswer failed.', failure);
    });

    it('leaves the focus in a field when it updates', async () => {
        const element = await modal([QUESTION]);
        await titled(element, 'Accept the terms');
        const input = find<HTMLInputElement>(element, 'input');
        input.focus();
        element.requestUpdate();
        await element.updateComplete;
        expect(element.shadowRoot?.activeElement).toBe(input);
    });

    it('can update while it is not in the page', async () => {
        const element = await modal([NEWS]);
        await titled(element, 'Snow day');
        element.remove();
        element.requestUpdate();
        await expect(element.updateComplete).resolves.toBe(true);
    });

    it('moves the focus on when it also moves in the page', async () => {
        const element = await modal([NEWS, MORE]);
        await titled(element, 'Snow day');
        find(element, '.close').click();
        document.body.append(element);
        await titled(element, 'More news');
        expect(element.shadowRoot?.activeElement).toBe(find(element, 'h2'));
        element.remove();
    });

    it('opens for the notifications of another request', async () => {
        const element = await modal([]);
        await vi.waitFor(() => {
            expect(server.urls).toHaveLength(2);
        });
        expect(dialog(element).open).toBe(false);
        server.on(NOTIFICATIONS, () => json([MORE]));
        element.filter = 'minPriority=3';
        await titled(element, 'More news');
        expect(server.urls.at(-1)).toBe(`${NOTIFICATIONS}?minPriority=3`);
    });

    it('keeps the text of an action readable under the pointer', async () => {
        const element = await modal([QUESTION]);
        await titled(element, 'Accept the terms');
        const action = find(element, '.action');
        await userEvent.hover(action);
        const { filter, backgroundImage, color } = getComputedStyle(action);
        expect([filter, color]).toEqual(['none', 'rgb(255, 255, 255)']);
        expect(backgroundImage).toContain('rgba(0, 0, 0, 0.1)');
    });

    it('takes its look from the page', async () => {
        const element = await modal([QUESTION]);
        await titled(element, 'Accept the terms');
        element.style.cssText = `--notif-modal-bg-color: rgb(1, 1, 1);
            --notif-modal-text-color: rgb(2, 2, 2); --bs-border-radius-lg: 7px;
            --notif-modal-action-bg-color: rgb(3, 3, 3)`;
        const { backgroundColor, color, borderRadius } = getComputedStyle(dialog(element));
        expect([backgroundColor, color, borderRadius]).toEqual([
            'rgb(1, 1, 1)',
            'rgb(2, 2, 2)',
            '7px',
        ]);
        const action = getComputedStyle(find(element, '.action:last-child'));
        expect(action.backgroundColor).toBe('rgb(3, 3, 3)');
    });
});
