/**
 * Opens a page that loads a component the way a portlet definition does: its element and its
 * script, as a classic deferred script or, in the projects with "module" in their name, as a module. The portal behind it is a mock, answered by Playwright.
 *
 * E2E_TARGET=legacy loads the published Vue components, version 1.0.4, with vue.min.js in place
 * of the built ones. Specs for what version 1 didn't have say so with `sinceVersion2()`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test as base, type Page } from '@playwright/test';

export type ComponentName =
    | 'notification-banner'
    | 'notification-icon'
    | 'notification-list'
    | 'notification-modal';

/** A request the page sent to the mock portal. */
export interface PortalRequest {
    readonly method: string;
    /** The path and query string. */
    readonly url: string;
    readonly authorization: string | undefined;
    readonly body: string;
}

export interface PortalOptions {
    readonly component: ComponentName;
    readonly markup: string;
    /** What the notification API answers: a body for a 200, or a status for a failure. */
    readonly notifications?: unknown;
    readonly status?: number;
    /** The query string of the page. */
    readonly query?: string;
}

/** The mock portal of a test. */
export interface Portal {
    /** Every request but those for the page and its scripts, in order. */
    readonly requests: PortalRequest[];
    /** Opens a page and waits until the component has its notifications. */
    open(options: PortalOptions): Promise<void>;
}

export const LEGACY = process.env['E2E_TARGET'] === 'legacy';
export const USER_INFO = '/uPortal/api/v5-1/userinfo';
export const NOTIFICATIONS = '/NotificationPortlet/api/v2/notifications';

/** A token of the form that the portal's userinfo endpoint answers with. */
export const TOKEN = `${btoa('{"alg":"none"}')}.${btoa('{"sub":"student"}')}.sig`.replaceAll(
    '=',
    '',
);

const root = join(import.meta.dirname, '..');

/** How the page loads the script, set by the project (playwright.config.ts). */
export type ScriptType = 'classic' | 'module';

/** The built script of a component, or the published one of version 1. */
export function scriptFile(name: string): string {
    if (name === 'vue') {
        return join(root, '.legacy/vue/dist/vue.min.js');
    }
    return LEGACY
        ? join(root, '.legacy', name, 'dist', `${name}.min.js`)
        : join(root, '@uportal', name, 'dist', `${name}.min.js`);
}

/** Skips a test for the Vue components. */
export function sinceVersion2(): void {
    base.skip(LEGACY, 'since version 2');
}

/** Lets a page that should show nothing show it if it were going to. */
export async function settled(page: Page): Promise<void> {
    await page.waitForLoadState('networkidle');
}

/** Fails for accessibility problems (WCAG 2.2 A and AA) in the page. */
export async function expectAccessible(page: Page): Promise<void> {
    const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
    expect(
        violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) })),
    ).toEqual([]);
}

export const test = base.extend<{ portal: Portal; scriptType: ScriptType }>({
    scriptType: ['classic', { option: true }],
    portal: async ({ context, page, scriptType }, use) => {
        const requests: PortalRequest[] = [];
        await use({
            requests,
            async open({ component, markup, notifications = [], status = 200, query = '' }) {
                const scripts = LEGACY ? ['vue', component] : [component];
                const html = `<!doctype html>
                    <html lang="en">
                        <head>
                            <meta name="viewport" content="width=device-width">
                            <title>Portal</title>
                            ${scripts.map((file) => `<script src="/${file}.js" ${scriptType === 'module' ? 'type="module"' : 'defer'}></script>`).join('\n')}
                        </head>
                        <body><button type="button" style="min-height: 24px">In the page</button>${markup}</body>
                    </html>`;
                // For the page itself and the tabs it opens
                await context.unrouteAll();
                await context.route('**/*', async (route) => {
                    const request = route.request();
                    const { pathname, search } = new URL(request.url());
                    if (pathname === '/page') {
                        await route.fulfill({ contentType: 'text/html', body: html });
                        return;
                    }
                    const file = scripts.find((candidate) => pathname === `/${candidate}.js`);
                    if (file !== undefined) {
                        await route.fulfill({
                            contentType: 'text/javascript',
                            body: readFileSync(scriptFile(file), 'utf8'),
                        });
                        return;
                    }
                    if (pathname === '/favicon.ico') {
                        await route.fulfill({ status: 404 });
                        return;
                    }
                    requests.push({
                        method: request.method(),
                        url: pathname + search,
                        authorization: request.headers()['authorization'],
                        body: request.postData() ?? '',
                    });
                    if (pathname.endsWith('userinfo')) {
                        await route.fulfill({ contentType: 'application/jwt', body: TOKEN });
                    } else if (pathname.endsWith('notifications')) {
                        await route.fulfill({ status, json: notifications });
                    } else {
                        await route.fulfill({
                            contentType: 'text/html',
                            body: '<title>Elsewhere</title>',
                        });
                    }
                });
                const answered = page.waitForResponse((response) =>
                    new URL(response.url()).pathname.endsWith('notifications'),
                );
                await page.goto(`https://portal.example/page${query}`);
                await (await answered).finished();
            },
        });
    },
});

export { expect };
