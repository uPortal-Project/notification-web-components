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
import { NotificationList } from './notification-list';

const TICKET = {
    id: 'ticket',
    title: 'Ticket <issued>',
    url: 'https://library.example/ticket',
    linkText: 'Pay',
    source: 'Parking office',
    body: 'Pay <a href="/fee">the fee</a>',
    dueDate: { time: Date.UTC(2011, 7, 9, 12) },
    attributes: { READ: ['false'], category: ['Parking', 'Fees'] },
    availableActions: [
        { id: 'read', label: 'Mark as read', apiUrl: '/read/ticket' },
        { id: 'hide', label: 'Hide', apiUrl: '/hide/ticket' },
    ],
};

let server: FetchStub;
let submitted: string[];

beforeEach(() => {
    server = new FetchStub();
    submitted = [];
    vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(function submit(
        this: HTMLFormElement,
    ) {
        submitted.push(`${this.method} ${this.getAttribute('action')} ${this.target}`);
    });
});

afterEach(() => {
    cleanupFixtures();
    vi.restoreAllMocks();
});

async function list(notifications: unknown[], attributes = ''): Promise<NotificationList> {
    server.on(NOTIFICATIONS, () => json(notifications));
    const element = await fixture<NotificationList>(
        `<notification-list ${attributes}></notification-list>`,
    );
    await vi.waitFor(() => {
        expect(find(element, '.notification-list-container').ariaBusy).toBeNull();
    });
    return element;
}

const menuButton = (element: Element) => find(element, '.media-actions button');

describe('notification-list', () => {
    it('shows a notification in full, and is accessible', async () => {
        const element = await list([TICKET]);
        const article = find(element, 'article');
        expect(textOf(article.querySelector('h4'))).toBe('Ticket <issued> (unread)');
        expect(textOf(article.querySelector('.source'))).toBe('Source: Parking office');
        expect(textOf(article)).toMatch(/Parking, Fees - Due .+ ago on 08\/09\/2011/);
        const link = find<HTMLAnchorElement>(element, '.media-link a');
        expect([link.href, link.target, textOf(link)]).toEqual([TICKET.url, '_blank', 'Pay']);
        expect(await axeViolations(element)).toEqual([]);
    });

    it('shows a notification with nothing in it', async () => {
        const element = await list([{}]);
        expect(textOf(find(element, 'article'))).toBe('');
        expect(find(element, 'article').hasAttribute('id')).toBe(false);
        expect(await axeViolations(element)).toEqual([]);
    });

    it('shows the parts that a notification has', async () => {
        const element = await list([
            {
                dueDate: { time: Date.UTC(2099, 1, 3, 12) },
                availableActions: TICKET.availableActions,
            },
            { attributes: { category: ['Fees'] }, url: 'https://library.example/' },
            { url: 'javascript:void 0' },
        ]);
        const [due, category, script] = findAll(element, 'article');
        expect(textOf(due)).toBe('Due on 02/03/2099');
        expect(menuButton(element).getAttribute('aria-label')).toBe('Actions');
        expect(textOf(category)).toBe('Fees https://library.example/');
        expect(script?.querySelector('a')).toBeNull();
        await userEvent.click(menuButton(element));
        expect(await axeViolations(element)).toEqual([]);
    });

    it('works with the mouse in the menu of actions', async () => {
        const element = await list([TICKET, TICKET]);
        expect(menuButton(element).getAttribute('aria-label')).toBe('Actions for Ticket <issued>');
        await userEvent.click(menuButton(element));
        expect(findAll(element, '[role="menu"]')).toHaveLength(1);
        expect(textOf(element.shadowRoot?.activeElement)).toBe('Mark as read');
        expect(await axeViolations(element)).toEqual([]);
        await userEvent.click(find(element, '[role="menuitem"]:last-child'));
        expect(submitted).toEqual(['post /hide/ticket _blank']);
        expect(findAll(element, '[role="menu"]')).toEqual([]);
        expect(element.shadowRoot?.activeElement).toBe(menuButton(element));
    });

    it('works with the keyboard in the menu of actions', async () => {
        const element = await list([TICKET]);
        menuButton(element).focus();
        await userEvent.keyboard('{Enter}');
        await element.updateComplete;
        await userEvent.keyboard('{ArrowDown}');
        expect(textOf(element.shadowRoot?.activeElement)).toBe('Hide');
        await userEvent.keyboard('{ArrowDown}{Enter}');
        expect(submitted).toEqual(['post /read/ticket _blank']);
        await userEvent.keyboard('{ArrowDown}');
        await element.updateComplete;
        await userEvent.keyboard('{Tab}');
        expect(findAll(element, '[role="menu"]')).toEqual([]);
    });

    it('copes with null in every field', async () => {
        const fields = ['id', 'title', 'body', 'url', 'linkText', 'source', 'image', 'dueDate'];
        const nothing = Object.fromEntries(
            [...fields, 'attributes', 'availableActions'].map((field) => [field, null]),
        );
        const element = await list([nothing, TICKET]);
        expect(findAll(element, 'article').map((article) => article.id)).toEqual(['', 'ticket']);
        expect(textOf(find(element, 'article'))).toBe('');
    });

    it('asks for what a page set just after it added the element', async () => {
        const element = document.createElement('notification-list');
        document.body.append(element);
        element.setAttribute('notification-api-url', '/mine/notifications');
        element.debug = true;
        server.on('/mine/notifications', () => json([TICKET]));
        await vi.waitFor(() => {
            expect(findAll(element, 'article')).toHaveLength(1);
        });
        expect(server.urls.at(-1)).toBe('/mine/notifications');
        element.remove();
    });

    it('asks for what a page set before the script defined the element', async () => {
        const element = document.createElement('notification-list-later');
        Object.assign(element, { notificationApiUrl: '/mine/notifications', debug: true });
        document.body.append(element);
        server.on('/mine/notifications', () => json([TICKET]));
        customElements.define('notification-list-later', class extends NotificationList {});
        await vi.waitFor(() => {
            expect(findAll(element, 'article')).toHaveLength(1);
        });
        expect(server.urls.at(-1)).toBe('/mine/notifications');
        element.remove();
    });

    it('closes the menu when it loads other notifications', async () => {
        const element = await list([TICKET]);
        await userEvent.click(menuButton(element));
        element.notificationApiUrl = `${NOTIFICATIONS}?other`;
        await vi.waitFor(() => {
            expect(server.urls.at(-1)).toBe(`${NOTIFICATIONS}?other`);
            expect(findAll(element, 'article')).toHaveLength(1);
        });
        expect(findAll(element, '[role="menu"]')).toEqual([]);
    });

    it('gives the ID token to another origin only if the page allows it', async () => {
        const url = 'https://api.example.edu/notifications';
        server.on(url, () => json([]));
        const element = await fixture<NotificationList>(
            `<notification-list notification-api-url="${url}"></notification-list>`,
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

    it('says when there is nothing to show', async () => {
        const element = await list([]);
        expect(textOf(find(element, '[role="status"]'))).toBe('No results found.');
        expect(textOf(find(element, '[role="alert"]'))).toBe('');
        expect(await axeViolations(element)).toEqual([]);
    });

    it.each([
        [USER_INFO, 'There was a problem authorizing this request.'],
        [NOTIFICATIONS, 'There was a problem retrieving notifications.'],
    ])('says what failed (%s)', async (path, message) => {
        const error = vi.spyOn(console, 'error').mockReturnValue();
        const element = await fixture<NotificationList>(
            '<notification-list notification-api-url="/none"></notification-list>',
        );
        server.on(path, () => new Response('', { status: 500 }));
        element.notificationApiUrl = NOTIFICATIONS;
        await vi.waitFor(() => {
            expect(textOf(find(element, '[role="alert"]'))).toBe(message);
        });
        expect(textOf(find(element, '[role="status"]'))).toBe('');
        expect(error).toHaveBeenCalled();
        expect(await axeViolations(element)).toEqual([]);
    });

    it('falls back to its own colors when it cannot read the color map', async () => {
        const error = vi.spyOn(console, 'error').mockReturnValue();
        const element = await list(
            [{ attributes: { category: ['Holds'] } }],
            'color-map="{Holds: red}"',
        );
        const color = () => getComputedStyle(find(element, '.img-placeholder')).color;
        expect(color()).toBe('rgb(72, 125, 249)');
        expect(error).toHaveBeenCalledOnce();
        element.colorMap = '{"Holds": 5}';
        await element.updateComplete;
        expect(color()).toBe('rgb(153, 153, 153)');
        element.colorMap = '5';
        await element.updateComplete;
        expect(color()).toBe('rgb(72, 125, 249)');
    });

    it('tells assistive technology which notification is highlighted', async () => {
        const address = window.location.href;
        const url = new URL(address);
        url.searchParams.set('highlight', 'ticket');
        window.history.replaceState(null, '', url);
        try {
            const element = await list([{ id: 'other' }, TICKET]);
            expect(find(element, '[aria-current="true"]').id).toBe('ticket');
            expect(await axeViolations(element)).toEqual([]);
        } finally {
            window.history.replaceState(null, '', address);
        }
    });

    it('replaces an image that fails to load', async () => {
        const element = await list([{ title: 'Photo', image: '/missing-image.png' }]);
        await vi.waitFor(() => {
            expect(findAll(element, 'img')).toEqual([]);
        });
        expect(findAll(element, '.img-placeholder')).toHaveLength(1);
    });
});
