import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { axeViolations } from '../../../src/test-support/axe';
import { FetchStub, json, NOTIFICATIONS, USER_INFO } from '../../../src/test-support/fetch-stub';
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

    it('sends cookies to an API on another origin', async () => {
        await banner();
        expect(server.requests.at(-1)?.init.credentials).toBe('include');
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
