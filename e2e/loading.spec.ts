import { READ } from './notifications';
import { expect, sinceVersion2, test, type ComponentName } from './portal';

const COMPONENTS: readonly ComponentName[] = [
    'notification-banner',
    'notification-icon',
    'notification-list',
    'notification-modal',
];

for (const component of COMPONENTS) {
    test(`${component} loads more than once, as a script and as a module`, async ({
        page,
        portal,
    }) => {
        sinceVersion2();
        const errors: string[] = [];
        page.on('pageerror', (error) => {
            errors.push(error.message);
        });
        // As on a page with several portlets that each bring the script along
        await portal.open({
            component,
            markup: `<script src="/${component}.js"></script>
                <script src="/${component}.js" type="module"></script>
                <${component}></${component}>`,
            notifications: [READ],
        });
        await expect(page.locator(component)).toHaveJSProperty('debug', false);
        // The panel of the icon is closed
        await expect(page.locator(`${component} button, ${component} h4`).first()).toBeVisible();
        expect(portal.requests).toHaveLength(2);
        expect(errors).toEqual([]);
        const names = await page.evaluate(() =>
            Object.keys(window).filter((name) => name.includes('uportal')),
        );
        expect(names).toEqual([]);
    });
}
