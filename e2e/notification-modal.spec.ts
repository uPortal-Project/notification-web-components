import type { Locator, Page } from '@playwright/test';
import { QUESTION, READ, UNREAD } from './notifications';
import {
    expect,
    expectAccessible,
    NOTIFICATIONS,
    settled,
    sinceVersion2,
    test,
    TOKEN,
    USER_INFO,
} from './portal';

const component = 'notification-modal';

function modal(attributes = ''): string {
    return `<notification-modal ${attributes}></notification-modal>`;
}

/** The heading of the open dialog. */
function heading(page: Page): Locator {
    return page.getByRole('dialog').getByRole('heading');
}

test('gets an ID token and sends it to the notification API', async ({ page, portal }) => {
    await portal.open({ component, markup: modal() });
    expect(portal.requests).toMatchObject([
        { method: 'GET', url: USER_INFO },
        { method: 'GET', url: NOTIFICATIONS, authorization: `Bearer ${TOKEN}` },
    ]);
    await settled(page);
    await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('takes the addresses and a filter from its attributes', async ({ portal }) => {
    await portal.open({
        component,
        markup: modal(
            `user-info-api-url="/other/userinfo" notification-api-url="/other/notifications"
             filter="minPriority=3"`,
        ),
    });
    expect(portal.requests.map(({ url }) => url)).toEqual([
        '/other/userinfo',
        '/other/notifications?minPriority=3',
    ]);
});

test('asks for no token in debug mode', async ({ portal }) => {
    await portal.open({ component, markup: modal('debug') });
    expect(portal.requests.map(({ url }) => url)).toEqual([NOTIFICATIONS]);
});

test('has its attributes as properties, with the defaults', async ({ page, portal }) => {
    await portal.open({ component, markup: modal() });
    const element = page.locator('notification-modal');
    await expect(element).toHaveJSProperty('userInfoApiUrl', USER_INFO);
    await expect(element).toHaveJSProperty('notificationApiUrl', NOTIFICATIONS);
    await expect(element).toHaveJSProperty('filter', '');
    await expect(element).toHaveJSProperty('debug', false);
});

test('shows the notifications one after another', async ({ page, portal }) => {
    await portal.open({ component, markup: modal(), notifications: [UNREAD, READ, UNREAD] });
    await expect(heading(page)).toHaveText('Bike ticket');
    await expect(page.getByRole('dialog').locator('strong')).toHaveText('registered');
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(heading(page)).toHaveText('Book available');
    await page.keyboard.press('Escape');
    await expect(heading(page)).toHaveText('Bike ticket');
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
});

test('stays until the user chooses an action, and sends the fields', async ({ page, portal }) => {
    await portal.open({ component, markup: modal(), notifications: [QUESTION, READ] });
    await expect(heading(page)).toHaveText('Accept the terms');
    await expect(page.getByRole('button', { name: 'Close' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await settled(page);
    await expect(heading(page)).toHaveText('Accept the terms');
    const answer = page.waitForRequest('**/answer/accept');
    await page.getByRole('button', { name: 'Accept' }).click();
    await expect(heading(page)).toHaveText('Book available');
    const request = await answer;
    expect(request.method()).toBe('POST');
    // The browser tests of the component check the fields themselves
    expect(request.headers()['content-type']).toContain('multipart/form-data');
    expect(page.url()).toContain('/page');
});

test('goes to the action of a notification that redirects', async ({ page, portal }) => {
    await portal.open({
        component,
        markup: modal(),
        notifications: [{ ...QUESTION, redirect: true }],
    });
    await page.getByRole('button', { name: 'Decline' }).click();
    await page.waitForURL('**/answer/decline');
    expect(portal.requests.at(-1)).toMatchObject({ method: 'POST', body: 'agree=yes' });
});

for (const status of [500, 403]) {
    test(`shows nothing after a ${status}`, async ({ page, portal }) => {
        await portal.open({ component, markup: modal(), status });
        await settled(page);
        await expect(page.getByRole('dialog')).toHaveCount(0);
    });
}

test('keeps the focus in the dialog, then gives it back', async ({ page, portal }) => {
    sinceVersion2();
    await portal.open({
        component,
        // Notifications that arrive once the user is already in the page
        markup: modal('notification-api-url="/none/notifications"'),
    });
    const before = page.getByText('In the page');
    await before.focus();
    await page.route('**/later/notifications', (route) => route.fulfill({ json: [UNREAD, READ] }));
    await page.locator('notification-modal').evaluate((element) => {
        element.setAttribute('notification-api-url', '/later/notifications');
    });
    await expect(heading(page)).toBeFocused();
    await expectAccessible(page);
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Close' })).toBeFocused();
    // Around the dialog, past the browser's own controls, and never into the page
    for (let press = 0; press < 4; press += 1) {
        // One key after another
        // oxlint-disable-next-line no-await-in-loop
        await page.keyboard.press('Tab');
        // oxlint-disable-next-line no-await-in-loop
        await expect(before).not.toBeFocused();
    }
    await page.getByRole('button', { name: 'Close' }).focus();
    await page.keyboard.press('Enter');
    await expect(heading(page)).toHaveText('Book available');
    await expect(heading(page)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(before).toBeFocused();
});

test('closes with a click on the backdrop', async ({ page, portal }) => {
    sinceVersion2();
    await portal.open({ component, markup: modal(), notifications: [READ] });
    await expect(heading(page)).toHaveText('Book available');
    await page.mouse.click(5, 5);
    await expect(page.getByRole('dialog')).toBeHidden();
});

test('fits into the window with a long notification', async ({ page, portal }) => {
    sinceVersion2();
    await portal.open({
        component,
        markup: modal(),
        notifications: [{ ...QUESTION, body: '<p>A long story.</p>'.repeat(100) }],
    });
    await expect(page.getByRole('dialog')).toBeInViewport({ ratio: 1 });
    await page.getByRole('button', { name: 'Accept' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
});
