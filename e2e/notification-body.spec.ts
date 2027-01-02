/** How the HTML in the body of a notification is shown. */
import { READ } from './notifications';
import { expect, settled, sinceVersion2, test } from './portal';

const BODY = `<p id="notice" style="color: rgb(1, 2, 3); text-align: center; text-decoration: underline; font-size: 20px; position: fixed; inset: 0; z-index: 9999; background: url(/tile.png) rgb(255, 238, 186)">Closed today</p>
    <img src="/logo.png" alt="Logo" style="width: 40px; height: 20px; position: absolute">
    <img src="ftp://library.example/map.png" alt="Map">`;

for (const cleaner of ['the cleaner of the browser', 'the library']) {
    test(`keeps colors, text styles and sizes in a body, with ${cleaner}`, async ({
        page,
        portal,
    }) => {
        sinceVersion2();
        if (cleaner === 'the library') {
            // Safari has no Sanitizer API, so there both tests are the same
            await page.addInitScript(() => {
                Reflect.deleteProperty(window, 'Sanitizer');
            });
        }
        await portal.open({
            component: 'notification-modal',
            markup: '<notification-modal></notification-modal>',
            notifications: [{ ...READ, body: BODY, attributes: {} }],
        });
        const notice = page.getByText('Closed today');
        await expect(notice).toBeVisible();
        await expect(notice).toHaveCSS('color', 'rgb(1, 2, 3)');
        await expect(notice).toHaveCSS('text-align', 'center');
        await expect(notice).toHaveCSS('text-decoration-line', 'underline');
        await expect(notice).toHaveCSS('font-size', '20px');
        await expect(notice).toHaveCSS('background-color', 'rgb(255, 238, 186)');
        await expect(notice).toHaveCSS('background-image', 'none');
        await expect(notice).toHaveCSS('position', 'static');
        await expect(notice).toHaveCSS('z-index', 'auto');
        await expect(page.getByAltText('Logo')).toHaveAttribute(
            'style',
            'width: 40px; height: 20px;',
        );
        await expect(page.getByAltText('Map')).not.toHaveAttribute('src');
        await settled(page);
        const addresses = portal.requests.map(({ url }) => url);
        expect(addresses).toContain('/logo.png');
        expect(addresses).not.toContain('/tile.png');
    });
}

for (const component of ['notification-banner', 'notification-list'] as const) {
    test(`scrolls a wide table inside the component (${component})`, async ({ page, portal }) => {
        sinceVersion2();
        await portal.open({
            component,
            markup: `<div style="width: 300px"><${component}></${component}></div>`,
            notifications: [
                {
                    ...READ,
                    body: '<table style="width: 900px; height: 60px"><td>Wide</td></table>',
                },
            ],
        });
        const table = page.getByRole('table');
        await expect(table).toHaveCSS('width', '900px');
        const beside = await table.evaluate((element) => {
            const { top, height } = element.getBoundingClientRect();
            return document.elementFromPoint(330, top + height / 2)?.localName;
        });
        expect(beside).not.toBe(component);
    });
}

for (const component of ['notification-banner', 'notification-list'] as const) {
    test(`holds a tall table beside short text (${component})`, async ({ page, portal }) => {
        sinceVersion2();
        await portal.open({
            component,
            markup: `<${component}></${component}><p>After it</p>`,
            notifications: [
                {
                    ...READ,
                    body: '<table align="left" style="width: 40px; height: 300px"><td>Tall</td></table>Text',
                },
            ],
        });
        const table = await page.getByRole('table').boundingBox();
        const after = await page.getByText('After it').boundingBox();
        expect(after?.y).toBeGreaterThanOrEqual((table?.y ?? Infinity) + (table?.height ?? 0));
    });
}
