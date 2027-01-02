import { QUESTION, READ, UNREAD } from './notifications';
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

const component = 'notification-list';

function list(attributes = '', content = ''): string {
    return `<notification-list ${attributes}>${content}</notification-list>`;
}

test('gets an ID token and sends it to the notification API', async ({ portal }) => {
    await portal.open({ component, markup: list() });
    expect(portal.requests).toMatchObject([
        { method: 'GET', url: USER_INFO },
        { method: 'GET', url: NOTIFICATIONS, authorization: `Bearer ${TOKEN}` },
    ]);
});

test('takes the addresses from its attributes', async ({ portal }) => {
    await portal.open({
        component,
        markup: list('oidc-url="/other/userinfo" notification-api-url="/other/notifications"'),
    });
    expect(portal.requests.map(({ url }) => url)).toEqual([
        '/other/userinfo',
        '/other/notifications',
    ]);
});

test('asks for no token in debug mode', async ({ portal }) => {
    await portal.open({ component, markup: list('debug') });
    expect(portal.requests.map(({ url }) => url)).toEqual([NOTIFICATIONS]);
});

test('has its attributes as properties, with the defaults', async ({ page, portal }) => {
    await portal.open({ component, markup: list() });
    const element = page.locator('notification-list');
    await expect(element).toHaveJSProperty('oidcUrl', USER_INFO);
    await expect(element).toHaveJSProperty('notificationApiUrl', NOTIFICATIONS);
    await expect(element).toHaveJSProperty('debug', false);
    await expect(element).toHaveJSProperty('colorMap', '{}');
});

test('shows an article for each notification', async ({ page, portal }) => {
    await portal.open({ component, markup: list(), notifications: [UNREAD, READ] });
    const articles = page.getByRole('article');
    await expect(articles).toHaveCount(2);
    const first = articles.first();
    await expect(first).toHaveAttribute('id', 'parking01');
    await expect(first.getByRole('heading')).toContainText('Bike ticket <issued>');
    await expect(first).toContainText('Your bike must be registered.');
    await expect(first).toContainText(/Source:\s+Demo Service/);
    await expect(first).toContainText(/Parking, Fees\W+Due .+ years ago on 08\/09\/2011/);
    await expect(first.locator('strong', { hasText: 'registered' })).toBeVisible();
    await expect(articles.nth(1)).toContainText('Due on 02/03/2099');
    if (!LEGACY) {
        await expectAccessible(page);
    }
});

test('opens the address of a notification in a new tab', async ({ page, portal }) => {
    await portal.open({ component, markup: list(), notifications: [UNREAD, READ] });
    const links = page.locator('notification-list a');
    await expect(links).toHaveText(['Pay the fee', 'https://library.example/book']);
    const popup = page.waitForEvent('popup');
    await links.nth(1).click();
    await (await popup).waitForURL('https://library.example/book');
});

test('posts an action into a new tab', async ({ page, portal }) => {
    await portal.open({ component, markup: list(), notifications: [QUESTION] });
    await page.getByRole('article').getByRole('button').first().click();
    const popup = page.waitForEvent('popup');
    await page.getByRole('menuitem', { name: 'Accept' }).click();
    await (await popup).waitForURL('**/answer/accept');
    expect(portal.requests).toContainEqual(
        expect.objectContaining({ method: 'POST', url: '/answer/accept' }),
    );
});

test('shows an image, or a placeholder for one that fails', async ({ page, portal }) => {
    const image = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    await portal.open({
        component,
        markup: list(),
        notifications: [
            { ...READ, image },
            { ...READ, image: '/not-an-image.png' },
        ],
    });
    const articles = page.getByRole('article');
    await expect(articles.first().locator('img')).toHaveAttribute('src', image);
    await expect(articles.nth(1).locator('.img-placeholder')).toBeVisible();
    await expect(articles.nth(1).locator('img')).toHaveCount(0);
});

test('colors the placeholder by the first category', async ({ page, portal }) => {
    await portal.open({
        component,
        markup: list(`color-map='{"Parking": "#010203"}'`),
        notifications: [
            UNREAD,
            { ...READ, attributes: { category: ['Holds'] } },
            { ...READ, attributes: { category: ['Unknown'] } },
        ],
    });
    const placeholders = page.locator('.img-placeholder');
    await expect(placeholders.nth(0)).toHaveCSS('color', 'rgb(1, 2, 3)');
    await expect(placeholders.nth(1)).toHaveCSS('color', 'rgb(72, 125, 249)');
    await expect(placeholders.nth(2)).toHaveCSS('color', 'rgb(153, 153, 153)');
});

for (const name of ['highlight', 'pP_highlight']) {
    test(`highlights the notification in ${name}`, async ({ page, portal }) => {
        await portal.open({
            component,
            markup: list(),
            notifications: [UNREAD, READ],
            query: `?${name}=book01`,
        });
        await expect(page.locator('#parking01 .unread')).toHaveCSS(
            'background-color',
            'rgb(240, 248, 255)',
        );
        await expect(page.locator('#book01 .highlight')).toHaveCSS(
            'background-color',
            'rgb(240, 255, 240)',
        );
    });
}

test('takes its colors from the custom properties of the page', async ({ page, portal }) => {
    await portal.open({
        component,
        markup: `<style>:root {
                --notif-unread-bg-color: rgb(1, 1, 1);
                --notif-read-bg-color: rgb(2, 2, 2);
                --notif-list-icon-ph-color: rgb(3, 3, 3);
            }</style>${list()}`,
        notifications: [UNREAD, READ],
    });
    await expect(page.locator('.unread')).toHaveCSS('background-color', 'rgb(1, 1, 1)');
    await expect(page.locator('.read')).toHaveCSS('background-color', 'rgb(2, 2, 2)');
    await expect(page.locator('.img-placeholder').first()).toHaveCSS('color', 'rgb(3, 3, 3)');
});

test('says when there is nothing to show', async ({ page, portal }) => {
    await portal.open({ component, markup: list() });
    await expect(page.getByText('No results found.')).toBeVisible();
});

test('shows the header and footer of the page around the list', async ({ page, portal }) => {
    await portal.open({
        component,
        markup: list('', '<h2 slot="header">Recent</h2><p slot="footer">That is all</p>'),
        notifications: [READ],
    });
    await expect(page.getByRole('article')).toBeVisible();
    // The Vue version copies the page's elements into its shadow root
    const header = await page.getByText('Recent').last().boundingBox();
    const article = await page.getByRole('article').boundingBox();
    const footer = await page.getByText('That is all').last().boundingBox();
    expect(header?.y).toBeLessThan(article?.y ?? 0);
    expect(article?.y).toBeLessThan(footer?.y ?? 0);
});

test('works with the keyboard alone', async ({ page, portal }) => {
    sinceVersion2();
    await portal.open({ component, markup: list(), notifications: [QUESTION] });
    const button = page.getByRole('button', { name: 'Actions for Accept the terms' });
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menuitem', { name: 'Accept' })).toBeFocused();
    await expectAccessible(page);
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: 'Decline' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toBeHidden();
    await expect(button).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(page.getByRole('menuitem', { name: 'Decline' })).toBeFocused();
    const popup = page.waitForEvent('popup');
    await page.keyboard.press('Enter');
    await (await popup).waitForURL('**/answer/decline');
});

test('says that it could not load the notifications', async ({ page, portal }) => {
    sinceVersion2();
    await portal.open({ component, markup: list(), status: 500 });
    await expect(page.getByRole('alert')).toHaveText(
        'There was a problem retrieving notifications.',
    );
});
