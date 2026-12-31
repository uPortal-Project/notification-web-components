import { READ, UNREAD } from './notifications';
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

const component = 'notification-banner';
const markup = '<notification-banner></notification-banner>';

test('gets an ID token and sends it to the notification API', async ({ portal }) => {
    await portal.open({ component, markup });
    expect(portal.requests).toMatchObject([
        { method: 'GET', url: USER_INFO },
        { method: 'GET', url: NOTIFICATIONS, authorization: `Bearer ${TOKEN}` },
    ]);
});

test('takes the addresses and a filter from its attributes', async ({ portal }) => {
    await portal.open({
        component,
        markup: `<notification-banner user-info-api-url="/other/userinfo"
            notification-api-url="/other/notifications" filter="maxPriority=2"></notification-banner>`,
    });
    expect(portal.requests.map(({ url }) => url)).toEqual([
        '/other/userinfo',
        '/other/notifications?maxPriority=2',
    ]);
});

test('asks for no token in debug mode', async ({ portal }) => {
    await portal.open({
        component,
        markup: '<notification-banner debug="true"></notification-banner>',
    });
    expect(portal.requests.map(({ url }) => url)).toEqual([NOTIFICATIONS]);
});

test('has its attributes as properties, with the defaults', async ({ page, portal }) => {
    await portal.open({ component, markup });
    const banner = page.locator('notification-banner');
    await expect(banner).toHaveJSProperty('userInfoApiUrl', USER_INFO);
    await expect(banner).toHaveJSProperty('notificationApiUrl', NOTIFICATIONS);
    await expect(banner).toHaveJSProperty('filter', '');
    await expect(banner).toHaveJSProperty('debug', false);
});

test('shows an alert for each notification, with an HTML body', async ({ page, portal }) => {
    await portal.open({ component, markup, notifications: [UNREAD, READ] });
    const alerts = page.locator('notification-banner').getByRole('alert');
    await expect(alerts).toHaveCount(2);
    await expect(alerts.first().getByRole('heading')).toContainText('Bike ticket <issued>');
    await expect(alerts.first().locator('strong')).toHaveText('registered');
    await expect(alerts.nth(1)).toContainText('Pick it up at the desk.');
    await expect(alerts.nth(1)).toHaveCSS('background-color', 'rgb(209, 236, 241)');
    await expect(alerts.nth(1)).toHaveCSS('color', 'rgb(12, 84, 96)');
    await expectAccessible(page);
});

for (const answer of [{ notifications: [] }, { status: 500 }, { status: 403 }]) {
    test(`shows nothing after ${JSON.stringify(answer)}`, async ({ page, portal }) => {
        await portal.open({ component, markup, ...answer });
        await settled(page);
        await expect(page.locator('notification-banner').getByRole('alert')).toHaveCount(0);
    });
}

test('shows notifications that arrive later', async ({ page, portal }) => {
    sinceVersion2();
    await portal.open({
        component,
        markup: '<notification-banner refresh="200"></notification-banner>',
        notifications: [READ],
    });
    await expect(page.getByRole('alert')).toHaveCount(1);
    await page.route('**/v2/notifications', (route) => route.fulfill({ json: [UNREAD, READ] }));
    await expect(page.getByRole('alert')).toHaveCount(2);
});

test('dismisses an alert, and does not show it again', async ({ page, portal }) => {
    sinceVersion2();
    const options = {
        component,
        markup: '<notification-banner dismissible></notification-banner>',
    } as const;
    await portal.open({ ...options, notifications: [UNREAD, READ] });
    const alerts = page.getByRole('alert');
    await expect(alerts).toHaveCount(2);
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Dismiss: Bike ticket <issued>' }).focus();
    await page.keyboard.press('Enter');
    await expect(alerts).toHaveCount(1);
    await expect(page.getByRole('status')).toHaveText('Dismissed: Bike ticket <issued>');
    await expect(page.getByRole('button', { name: 'Dismiss: Book available' })).toBeFocused();
    // The next page of the portal, with something new
    await portal.open({
        ...options,
        notifications: [UNREAD, READ, { id: 'new01', title: 'Exam moved' }],
    });
    await expect(alerts.getByRole('heading')).toHaveText(['Book available', 'Exam moved']);
});

test('has nothing to dismiss without the attribute', async ({ page, portal }) => {
    await portal.open({ component, markup, notifications: [UNREAD] });
    await expect(page.getByRole('alert')).toHaveCount(1);
    await expect(page.locator('notification-banner').getByRole('button')).toHaveCount(0);
});
