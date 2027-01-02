import { READ, REDIRECTING, UNREAD } from './notifications';
import {
    expect,
    expectAccessible,
    LEGACY,
    NOTIFICATIONS,
    sinceVersion2,
    test,
    TOKEN,
    USER_INFO,
} from './portal';

const component = 'notification-icon';

function icon(attributes = '', content = ''): string {
    // On a dark background, as in the page header
    return `<div style="background: #001c4d">
        <notification-icon ${attributes}>${content}</notification-icon>
    </div>`;
}

const button = 'notification-icon button >> nth=0';

test('gets an ID token and sends it to the notification API', async ({ portal }) => {
    await portal.open({ component, markup: icon() });
    expect(portal.requests).toMatchObject([
        { method: 'GET', url: USER_INFO },
        { method: 'GET', url: NOTIFICATIONS, authorization: `Bearer ${TOKEN}` },
    ]);
});

test('asks for no token in debug mode', async ({ portal }) => {
    await portal.open({
        component,
        markup: icon('debug notification-api-url="/other/notifications"'),
    });
    expect(portal.requests.map(({ url }) => url)).toEqual(['/other/notifications']);
});

test('has its attributes as properties, with the defaults', async ({ page, portal }) => {
    await portal.open({ component, markup: icon() });
    const element = page.locator('notification-icon');
    await expect(element).toHaveJSProperty('userInfoApiUrl', USER_INFO);
    await expect(element).toHaveJSProperty('notificationApiUrl', NOTIFICATIONS);
    await expect(element).toHaveJSProperty('seeAllNotificationsUrl', '/uPortal/p/notification');
    await expect(element).toHaveJSProperty('countAllNotifications', false);
    await expect(element).toHaveJSProperty('debug', false);
    await expect(element).toHaveJSProperty('navigationStrategy', 'link');
});

for (const [attributes, count] of [
    ['', '1'],
    ['count-all-notifications="true"', '3'],
] as const) {
    test(`counts the notifications (${attributes || 'unread'})`, async ({ page, portal }) => {
        const notifications = [UNREAD, READ, { title: 'Not marked at all' }];
        await portal.open({ component, markup: icon(attributes), notifications });
        await expect(page.locator('.count')).toHaveText(count);
    });
}

test('shows an asterisk from ten on', async ({ page, portal }) => {
    const notifications = Array.from({ length: 10 }, (_, id) => ({ ...UNREAD, id }));
    await portal.open({ component, markup: icon(), notifications });
    await expect(page.locator('.count')).toHaveText('*');
});

test('shows no count for none', async ({ page, portal }) => {
    await portal.open({ component, markup: icon(), notifications: [READ] });
    await expect(page.locator(button)).toBeVisible();
    await expect(page.locator('.count')).toBeHidden();
});

test('opens and closes with its button', async ({ page, portal }) => {
    await portal.open({ component, markup: icon(), notifications: [UNREAD] });
    const title = page.getByText('Bike ticket <issued>');
    await expect(page.locator('.count')).toHaveText('1');
    await expect(title).toBeHidden();
    await page.locator(button).click();
    await expect(title).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Notifications' })).toBeVisible();
    if (!LEGACY) {
        await expectAccessible(page);
    }
    await page.locator(button).click();
    await expect(title).toBeHidden();
});

test('says when there are no notifications', async ({ page, portal }) => {
    await portal.open({ component, markup: icon() });
    await page.locator(button).click();
    await expect(page.getByText('no unread notifications')).toBeVisible();
});

test('says it in the words of the page', async ({ page, portal }) => {
    await portal.open({ component, markup: icon('', '<p slot="empty">All caught up</p>') });
    await page.locator(button).click();
    // The Vue version copies the page's element into its shadow root
    await expect(page.getByText('All caught up').last()).toBeVisible();
    await expect(page.getByText('no unread notifications')).toBeHidden();
});

test('links to the page with all notifications', async ({ page, portal }) => {
    await portal.open({ component, markup: icon('see-all-notifications-url="/all"') });
    await page.locator(button).click();
    await page.getByText('See All Notifications').click();
    await page.waitForURL('**/all');
});

test('opens the address of a notification in a new tab (link)', async ({ page, portal }) => {
    await portal.open({ component, markup: icon(), notifications: [READ] });
    await page.locator(button).click();
    const link = page.getByText('Book available');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    const popup = page.waitForEvent('popup');
    await link.click();
    await (await popup).waitForURL('https://library.example/book');
});

test('posts the action of a notification that redirects (link)', async ({ page, portal }) => {
    await portal.open({ component, markup: icon(), notifications: [REDIRECTING] });
    await page.locator(button).click();
    await page.getByText('Room available').click();
    await page.waitForURL('**/action/read/room01');
    expect(portal.requests.at(-1)).toMatchObject({
        method: 'POST',
        url: '/NotificationPortlet/api/v2/action/read/room01',
    });
});

test('goes to the notification in the list (list)', async ({ page, portal }) => {
    await portal.open({
        component,
        markup: icon('navigation-strategy="list" see-all-notifications-url="/all"'),
        notifications: [REDIRECTING],
    });
    await page.locator(button).click();
    await page.getByText('Room available').click();
    await page.waitForURL('**/all?highlight=room01');
});

test('takes its colors from the custom properties of the page', async ({ page, portal }) => {
    await portal.open({
        component,
        markup: `<style>:root {
                --notif-icon-fg-color: rgb(1, 1, 1);
                --notif-icon-fg-hover-color: rgb(1, 1, 1);
                --notif-icon-fg-alert-color: rgb(2, 2, 2);
                --notif-icon-bg-alert-color: rgb(3, 3, 3);
                --notif-heading-bg-color: rgb(4, 4, 4);
            }</style>${icon()}`,
        notifications: [UNREAD],
    });
    await page.locator(button).click();
    await expect(page.locator(button)).toHaveCSS('color', 'rgb(1, 1, 1)');
    await expect(page.locator('.count')).toHaveCSS('color', 'rgb(2, 2, 2)');
    await expect(page.locator('.count')).toHaveCSS('background-color', 'rgb(3, 3, 3)');
    await expect(page.locator('.dropdown-menu')).toHaveCSS('background-color', 'rgb(4, 4, 4)');
});

test('works with the keyboard alone', async ({ page, portal }) => {
    sinceVersion2();
    await portal.open({
        component,
        markup: icon('navigation-strategy="list" see-all-notifications-url="/all"'),
        notifications: [UNREAD, READ],
    });
    const bell = page.getByRole('button', { name: 'Notifications: 1 unread' });
    await bell.focus();
    await page.keyboard.press('Enter');
    await expect(bell).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('link', { name: 'Bike ticket <issued> (unread)' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('link', { name: 'Book available' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(bell).toHaveAttribute('aria-expanded', 'false');
    await expect(bell).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('link', { name: 'Bike ticket <issued> (unread)' })).toBeFocused();
    await page.keyboard.press('Enter');
    await page.waitForURL('**/all?highlight=parking01');
});

test('closes with a click elsewhere, and stays in the window', async ({ page, portal }) => {
    sinceVersion2();
    await portal.open({
        component,
        markup: `<div style="display: flex; justify-content: end">${icon()}</div>`,
        notifications: [UNREAD],
    });
    await page.locator(button).click();
    await expect(page.locator('.dropdown-menu')).toBeInViewport({ ratio: 1 });
    await page.getByText('In the page').click();
    await expect(page.locator('.dropdown-menu')).toBeHidden();
});

test('sits in the middle of the line of text around it', async ({ page, portal }) => {
    await portal.open({
        component,
        markup: `<div style="font: 14px/21px sans-serif">
            <div style="display: inline-block">${icon()}</div> <span id="next">Sign out</span>
        </div>`,
        notifications: [UNREAD],
    });
    await expect(page.locator('.count')).toBeVisible();
    const middle = async (selector: string): Promise<number> => {
        const box = await page.locator(selector).boundingBox();
        return (box?.y ?? 0) + (box?.height ?? 0) / 2;
    };
    expect(Math.abs((await middle(button)) - (await middle('#next')))).toBeLessThan(3);
});
