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
import './notification-banner';
import type { NotificationBanner } from './notification-banner';

const NEWS = [
    { id: 'a', title: 'Snow <day>', body: 'Campus is <strong>closed</strong>.' },
    { title: 'Without a body' },
];

let server: FetchStub;

beforeEach(() => {
    server = new FetchStub().on(NOTIFICATIONS, () => json(NEWS));
});

afterEach(() => {
    cleanupFixtures();
    sessionStorage.clear();
    vi.restoreAllMocks();
});

async function banner(attributes = ''): Promise<NotificationBanner> {
    const element = await fixture<NotificationBanner>(
        `<notification-banner ${attributes}></notification-banner>`,
    );
    await vi.waitFor(() => {
        expect(findAll(element, '.alert')).toHaveLength(NEWS.length);
    });
    return element;
}

describe('notification-banner', () => {
    it('shows an accessible alert for each notification', async () => {
        const element = await banner();
        const [first, second] = findAll(element, '[role="alert"]');
        expect(textOf(first?.querySelector('h4'))).toBe('Snow <day>');
        expect(first?.querySelector('strong')?.textContent).toBe('closed');
        expect(textOf(second)).toBe('Without a body');
        expect(await axeViolations(element)).toEqual([]);
    });

    it('has the readable colors of each Bootstrap variant', async () => {
        const element = await banner();
        const variants = [
            'info',
            'primary',
            'secondary',
            'success',
            'danger',
            'warning',
            'light',
            'dark',
        ];
        const violations: string[] = [];
        for (const variant of variants) {
            element.setAttribute('notification-variant', variant);
            // One look after another: they are the same element
            // oxlint-disable-next-line no-await-in-loop
            await element.updateComplete;
            expect(find(element, '.alert').className).toBe(`alert alert-${variant}`);
            // oxlint-disable-next-line no-await-in-loop
            violations.push(...(await axeViolations(element)));
        }
        expect(violations).toEqual([]);
    });

    it('takes a custom look from the page', async () => {
        const element = await banner('notification-variant="custom"');
        expect(await axeViolations(element)).toEqual([]);
        element.style.cssText = `--notif-banner-bg-color: rgb(1, 1, 1);
            --notif-banner-body-text-color: rgb(2, 2, 2); --notif-banner-border-color: rgb(3, 3, 3);
            --notif-banner-heading-text-color: rgb(4, 4, 4); --notif-banner-border-radius: 5px;
            --notif-banner-item-margin: 6px; --notif-banner-container-margin: 7px`;
        const style = getComputedStyle(find(element, '.alert'));
        expect(style.backgroundColor).toBe('rgb(1, 1, 1)');
        expect(style.color).toBe('rgb(2, 2, 2)');
        expect(style.borderColor).toBe('rgb(3, 3, 3)');
        expect(getComputedStyle(find(element, 'h4')).color).toBe('rgb(4, 4, 4)');
        expect(style.borderRadius).toBe('5px');
        expect(style.margin).toBe('6px');
        expect(getComputedStyle(find(element, '.notification-banner')).margin).toBe('7px');
    });

    it.each([
        ['', 32],
        ['notification-icon-size="sm"', 28],
        ['notification-icon-size="lg"', 42.65],
        ['notification-icon-size="2x"', 64],
        ['notification-icon-size="10x"', 320],
        ['notification-icon-size="11x"', 32],
    ])('sizes the icon (%s)', async (attributes, height) => {
        const element = await banner(attributes);
        expect(find(element, 'svg').getBoundingClientRect().height).toBeCloseTo(height, 0);
    });

    it('has two icons to choose from', async () => {
        const element = await banner();
        const info = find(element, 'svg').innerHTML;
        element.notificationIcon = 'exclamation-triangle';
        await element.updateComplete;
        expect(find(element, 'svg').innerHTML).not.toBe(info);
        element.notificationIcon = 'unknown';
        await element.updateComplete;
        expect(findAll(element, 'svg')).toEqual([]);
    });

    it('asks again every `refresh` milliseconds, and stops when it leaves the page', async () => {
        const element = await banner('debug refresh="20"');
        await vi.waitFor(() => {
            expect(server.urls.length).toBeGreaterThan(2);
        });
        element.remove();
        const count = server.urls.length;
        await new Promise((resolve) => {
            setTimeout(resolve, 100);
        });
        expect(server.urls).toHaveLength(count);
    });

    it('goes on asking after a move in the page', async () => {
        const element = await banner('debug refresh="50"');
        const count = server.urls.length;
        document.body.append(element);
        await vi.waitFor(() => {
            expect(server.urls.length).toBeGreaterThan(count + 1);
        });
        element.remove();
    });

    it('loads again when an attribute of the request changes', async () => {
        const element = await banner();
        element.setAttribute('filter', 'maxPriority=2');
        await vi.waitFor(() => {
            expect(server.urls).toEqual([
                USER_INFO,
                NOTIFICATIONS,
                USER_INFO,
                `${NOTIFICATIONS}?maxPriority=2`,
            ]);
        });
        element.notificationVariant = 'dark';
        await element.updateComplete;
        expect(server.urls).toHaveLength(4);
    });

    it('gives the ID token to another origin only if the page allows it', async () => {
        const url = 'https://api.example.edu/notifications';
        server.on(url, () => json([]));
        const element = await fixture<NotificationBanner>(
            `<notification-banner notification-api-url="${url}"></notification-banner>`,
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

    it('has no dismiss button unless the page asks for one', async () => {
        const element = await banner();
        expect(findAll(element, 'button, [role="status"], [tabindex]')).toEqual([]);
        element.dismissible = true;
        await element.updateComplete;
        expect(findAll(element, 'button')).toHaveLength(2);
        element.setAttribute('dismissible', 'false');
        await element.updateComplete;
        expect(findAll(element, 'button')).toEqual([]);
    });

    it('dismisses with the keyboard, says so, and moves the focus on', async () => {
        const element = await banner('dismissible');
        expect(findAll(element, 'button').map((button) => button.ariaLabel)).toEqual([
            'Dismiss: Snow <day>',
            'Dismiss: Without a body',
        ]);
        expect(await axeViolations(element)).toEqual([]);
        const second = findAll(element, '.alert')[1];
        find(element, 'button').focus();
        await userEvent.keyboard('{Enter}');
        await vi.waitFor(() => {
            expect(textOf(find(element, '[role="status"]'))).toBe('Dismissed: Snow <day>');
        });
        // The same alert as before, so that it isn't announced again
        expect(findAll(element, '.alert')).toEqual([second]);
        expect(element.shadowRoot?.activeElement).toBe(find(element, 'button'));
        await userEvent.keyboard('{Enter}');
        await vi.waitFor(() => {
            expect(findAll(element, '.alert')).toEqual([]);
            expect(element.shadowRoot?.activeElement).toBe(find(element, '.notification-banner'));
        });
        expect(await axeViolations(element)).toEqual([]);
    });

    it('names what has no title, and announces the same text again', async () => {
        server.on(NOTIFICATIONS, () => json([{ body: 'One' }, { body: 'Two' }]));
        const element = await banner('dismissible');
        const status = find(element, '[role="status"]');
        expect(findAll(element, 'button').map((button) => button.ariaLabel)).toEqual([
            'Dismiss',
            'Dismiss',
        ]);
        await userEvent.click(find(element, 'button'));
        await element.updateComplete;
        const announced = status.firstElementChild;
        expect(textOf(announced)).toBe('Dismissed');
        await userEvent.click(find(element, 'button'));
        await element.updateComplete;
        expect(textOf(status)).toBe('Dismissed');
        expect(status.firstElementChild).not.toBe(announced);
    });

    it('keeps its dismissals when it moves, whatever the store is', async () => {
        server.on(NOTIFICATIONS, () => json([{ title: 'One' }, { title: 'Two' }]));
        const error = vi.spyOn(console, 'error');
        const element = document.createElement('notification-banner');
        element.dismissible = true;
        const store = { read: () => [], write: () => undefined, self: {} };
        store.self = store;
        element.dismissals = store;
        document.body.append(element);
        await vi.waitFor(() => {
            expect(findAll(element, 'button')).toHaveLength(2);
        });
        find(element, 'button').click();
        await element.updateComplete;
        document.body.append(element);
        await element.updateComplete;
        expect(findAll(element, 'h4').map(textOf)).toEqual(['Two']);
        expect(error).not.toHaveBeenCalled();
        element.remove();
    });

    it('does not take the focus when it returns to the page after a dismissal', async () => {
        server.on(NOTIFICATIONS, () => json([{ title: 'One' }, { title: 'Two' }]));
        const element = await fixture<NotificationBanner>(
            '<notification-banner dismissible></notification-banner>',
        );
        await vi.waitFor(() => {
            expect(findAll(element, 'button')).toHaveLength(2);
        });
        find(element, 'button').click();
        element.remove();
        await element.updateComplete;
        document.body.append(element);
        element.notificationIcon = 'exclamation-triangle';
        await element.updateComplete;
        expect(findAll(element, 'button')).toHaveLength(1);
        expect(document.activeElement).toBe(document.body);
        element.remove();
    });

    it('moves the focus back from the last alert', async () => {
        const element = await banner('dismissible');
        await userEvent.click(find(element, '.alert:nth-of-type(2) button'));
        await vi.waitFor(() => {
            expect(element.shadowRoot?.activeElement?.ariaLabel).toBe('Dismiss: Snow <day>');
        });
    });

    it('remembers what a person dismissed, and shows what is new', async () => {
        const first = await banner('dismissible');
        await userEvent.click(find(first, 'button'));
        cleanupFixtures();
        server.on(NOTIFICATIONS, () => json([...NEWS, { id: 'new', title: 'New' }]));
        const next = await banner('dismissible');
        expect(findAll(next, 'h4').map(textOf)).toEqual(['Without a body', 'New']);
        // Without the attribute, everything is there
        next.dismissible = false;
        await next.updateComplete;
        expect(findAll(next, '.alert')).toHaveLength(3);
        cleanupFixtures();
        server.on(USER_INFO, () => new Response(`header.${btoa('{"sub":"sammy"}')}.signature`));
        server.on(NOTIFICATIONS, () => json(NEWS));
        expect(findAll(await banner('dismissible'), 'h4')).toHaveLength(2);
    });

    it.each([
        ['es-MX', 'Descartar: Snow <day>'],
        ['fr', 'Ignorer : Snow <day>'],
        ['de', 'Dismiss: Snow <day>'],
    ])('names the button in the language of the page (%s)', async (lang, name) => {
        const element = await banner(`dismissible lang="${lang}"`);
        expect(find(element, 'button').ariaLabel).toBe(name);
    });

    it('logs a failure and shows nothing', async () => {
        const error = vi.spyOn(console, 'error').mockReturnValue();
        server.on(NOTIFICATIONS, () => new Response('', { status: 500 }));
        const element = await fixture<NotificationBanner>(
            '<notification-banner></notification-banner>',
        );
        await vi.waitFor(() => {
            expect(error).toHaveBeenCalledOnce();
        });
        expect(findAll(element, '.alert')).toEqual([]);
    });
});
