import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { page, userEvent } from 'vite-plus/test/browser';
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
import './notification-icon';
import type { NotificationIcon } from './notification-icon';

const UNREAD = {
    id: 'a b&c',
    title: 'Ticket <issued>',
    url: 'https://library.example/ticket',
    attributes: { READ: ['false'] },
};
const READ = { id: 'b', title: 'Book available', url: 'https://library.example/book' };
const REDIRECTING = {
    ...UNREAD,
    title: 'Room available',
    availableActions: [{ id: 'MarkAsReadAndRedirectAction', apiUrl: '/read/room' }],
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

/** A bell on a dark background, as in the page header, that has its notifications. */
async function bell(
    notifications: unknown[],
    attributes = '',
    content = '',
): Promise<NotificationIcon> {
    server.on(NOTIFICATIONS, () => json(notifications));
    const element = await fixture<NotificationIcon>(
        `<notification-icon style="background: #001c4d" ${attributes}>${content}</notification-icon>`,
    );
    await vi.waitFor(() => {
        expect(server.urls.at(-1)).toBe(NOTIFICATIONS);
    });
    // The answer, its JSON and the update
    await new Promise((resolve) => {
        setTimeout(resolve);
    });
    await element.updateComplete;
    return element;
}

const button = (element: Element) => find(element, '#dropdownMenuButton');
const isOpen = (element: Element) => button(element).getAttribute('aria-expanded') === 'true';
const focused = (element: Element) => textOf(element.shadowRoot?.activeElement);

async function open(element: NotificationIcon): Promise<void> {
    await userEvent.click(button(element));
    expect(isOpen(element)).toBe(true);
}

describe('notification-icon', () => {
    it.each([
        [[], '', 'Notifications: 0 unread', ''],
        [[UNREAD, READ], '', 'Notifications: 1 unread', '1'],
        [[UNREAD, READ], 'count-all-notifications', 'Notifications: 2 in total', '2'],
        [Array.from({ length: 12 }, () => UNREAD), '', 'Notifications: 12 unread', '*'],
    ])('names its button by the number (%#)', async (notifications, attributes, name, count) => {
        const element = await bell(notifications, attributes);
        expect(button(element).getAttribute('aria-label')).toBe(name);
        expect(textOf(button(element))).toBe(count);
        expect(await axeViolations(element)).toEqual([]);
    });

    it.each([
        ['link', [UNREAD, READ, REDIRECTING]],
        ['list', [UNREAD, READ, REDIRECTING]],
        ['link', []],
    ])('is accessible when open (%s, %#)', async (strategy, notifications) => {
        const element = await bell(notifications, `navigation-strategy="${strategy}"`);
        await open(element);
        expect(await axeViolations(element)).toEqual([]);
    });

    it('says which notifications are unread', async () => {
        const element = await bell([UNREAD, READ]);
        await open(element);
        expect(findAll(element, 'li').map(textOf)).toEqual([
            'Ticket <issued> (unread)',
            'Book available',
        ]);
    });

    it('links to the notification in the list, with its id encoded', async () => {
        const attributes = 'navigation-strategy="list" see-all-notifications-url="/all?tab=1"';
        const element = await bell([UNREAD, { id: null, title: 'Without an id' }], attributes);
        await open(element);
        expect(findAll(element, 'a').map((link) => link.getAttribute('href'))).toEqual([
            '/all?tab=1&highlight=a%20b%26c',
            '/all?tab=1',
            '/all?tab=1',
        ]);
    });

    it('does not link to an address that runs script', async () => {
        const element = await bell([
            { title: 'Script', url: 'javascript:void 0' },
            { title: 'No address' },
        ]);
        await open(element);
        expect(findAll(element, 'li').map(textOf)).toEqual(['Script', 'No address']);
        expect(findAll(element, 'li a, li button')).toEqual([]);
    });

    it('posts the action of a notification that redirects, and closes', async () => {
        const element = await bell([REDIRECTING]);
        await open(element);
        await userEvent.click(find(element, 'li button'));
        expect(submitted).toEqual(['post /read/room _self']);
        expect(isOpen(element)).toBe(false);
    });

    it('closes after a link was followed', async () => {
        const element = await bell([READ]);
        await open(element);
        const link = find(element, 'li a');
        link.addEventListener('click', (event) => {
            event.preventDefault();
        });
        await userEvent.click(link);
        expect(isOpen(element)).toBe(false);
        expect(element.shadowRoot?.activeElement).toBe(button(element));
    });

    it('works with the keyboard', async () => {
        const element = await bell([UNREAD, READ]);
        button(element).focus();
        await userEvent.keyboard('{ArrowDown}');
        await element.updateComplete;
        expect(focused(element)).toBe('Ticket <issued> (unread)');
        await userEvent.keyboard('{ArrowDown}');
        expect(focused(element)).toBe('Book available');
        await userEvent.keyboard('{End}');
        expect(focused(element)).toBe('See All Notifications');
        await userEvent.keyboard('{ArrowDown}');
        expect(focused(element)).toBe('Ticket <issued> (unread)');
        await userEvent.keyboard('{ArrowUp}{Home}');
        expect(focused(element)).toBe('Ticket <issued> (unread)');
        // Other keys keep what they do
        await userEvent.keyboard('x');
        expect(isOpen(element)).toBe(true);
        await userEvent.keyboard('{Escape}');
        expect(isOpen(element)).toBe(false);
        expect(element.shadowRoot?.activeElement).toBe(button(element));
        // Closed, only the arrows open it, Up at the end
        await userEvent.keyboard('{Home}{Escape}');
        expect(isOpen(element)).toBe(false);
        await userEvent.keyboard('{ArrowUp}');
        await element.updateComplete;
        expect(focused(element)).toBe('See All Notifications');
    });

    it('closes when the focus leaves it, not when it moves within', async () => {
        const element = await bell([READ]);
        const after = document.createElement('button');
        element.after(after);
        button(element).focus();
        await userEvent.keyboard('{Enter}{Tab}');
        expect(focused(element)).toBe('Book available');
        expect(isOpen(element)).toBe(true);
        await userEvent.keyboard('{Tab}{Tab}');
        expect(document.activeElement).toBe(after);
        expect(isOpen(element)).toBe(false);
    });

    it('closes on a click elsewhere, and when it leaves the page', async () => {
        const element = await bell([READ]);
        await open(element);
        await userEvent.click(find(element, 'h3'));
        expect(isOpen(element)).toBe(true);
        document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        await element.updateComplete;
        expect(isOpen(element)).toBe(false);
        await open(element);
        document.body.append(element);
        await element.updateComplete;
        expect(isOpen(element)).toBe(false);
        element.remove();
    });

    it.each(['Escape', 'ArrowDown'])('is closed after the page removed it on %s', async (key) => {
        const element = await bell([READ]);
        const home = element.parentElement;
        await open(element);
        find(element, 'li a').focus();
        // Both keys move the focus, to the button or to the next item
        element.shadowRoot?.addEventListener(
            'focusin',
            () => {
                element.remove();
            },
            { once: true },
        );
        find(element, 'li a').dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
        expect(element.isConnected).toBe(false);
        home?.append(element);
        await element.updateComplete;
        expect(isOpen(element)).toBe(false);
        await open(element);
    });

    it('lets the user reach what the page put into its slot', async () => {
        const clicks: Event[] = [];
        const element = await bell([], '', '<button slot="empty">My settings</button>');
        const slotted = element.querySelector('button');
        slotted?.addEventListener('click', (event) => {
            clicks.push(event);
        });
        button(element).focus();
        await userEvent.keyboard('{Enter}{Tab}');
        expect(document.activeElement).toBe(slotted);
        expect(isOpen(element)).toBe(true);
        await userEvent.click(slotted as Element);
        expect(clicks).toHaveLength(1);
        await userEvent.keyboard('{Tab}');
        expect(focused(element)).toBe('See All Notifications');
        expect(isOpen(element)).toBe(true);
    });

    it('keeps Escape to itself while it is open', async () => {
        const keys: string[] = [];
        const listen = (event: KeyboardEvent) => {
            keys.push(event.key);
        };
        document.addEventListener('keydown', listen);
        const element = await bell([]);
        await open(element);
        await userEvent.keyboard('{Escape}');
        expect(keys).toEqual([]);
        await userEvent.keyboard('{Escape}');
        expect(keys).toEqual(['Escape']);
        document.removeEventListener('keydown', listen);
    });

    it('keeps its panel in the window when notifications arrive, or the window shrinks', async () => {
        await page.viewport(600, 600);
        const element = await bell([]);
        element.style.cssText = 'position: absolute; right: 200px; background: #001c4d';
        await open(element);
        const right = () => find(element, '.dropdown-menu').getBoundingClientRect().right;
        server.on('/long', () => json([{ title: 'A title that is quite long, '.repeat(5) }]));
        element.notificationApiUrl = '/long';
        await vi.waitFor(() => {
            expect(textOf(find(element, 'li'))).toContain('quite long');
        });
        expect(right()).toBeLessThanOrEqual(600);
        element.style.right = '20px';
        await page.viewport(420, 600);
        await vi.waitFor(() => {
            expect(right()).toBeLessThanOrEqual(420);
        });
    });

    it('gives the ID token to another origin only if the page allows it', async () => {
        const url = 'https://api.example.edu/notifications';
        server.on(url, () => json([]));
        const element = await fixture<NotificationIcon>(
            `<notification-icon notification-api-url="${url}"></notification-icon>`,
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

    it('keeps its panel in the window', async () => {
        await page.viewport(400, 600);
        const element = await bell([UNREAD, READ]);
        const edges = async (css: string) => {
            element.style.cssText = `position: absolute; background: #001c4d; ${css}`;
            await open(element);
            const { left, right } = find(element, '.dropdown-menu').getBoundingClientRect();
            await userEvent.click(button(element));
            return [left >= 0, right <= 400];
        };
        expect(await edges('left: 0')).toEqual([true, true]);
        expect(await edges('right: 0')).toEqual([true, true]);
        expect(await edges('right: 0; direction: rtl')).toEqual([true, true]);
        expect(await edges('left: 0; direction: rtl')).toEqual([true, true]);
    });

    it('loads again when an attribute of the request changes', async () => {
        const element = await bell([READ]);
        element.setAttribute('user-info-api-url', '/other/userinfo');
        vi.spyOn(console, 'error').mockReturnValue();
        await vi.waitFor(() => {
            expect(server.urls).toEqual([USER_INFO, NOTIFICATIONS, '/other/userinfo']);
        });
        element.navigationStrategy = 'list';
        await element.updateComplete;
        expect(server.urls).toHaveLength(3);
    });
});
