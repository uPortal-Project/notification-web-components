/**
 * Which origin gets the ID token. The two servers here are real ones, because a browser doesn't
 * treat the answers of Playwright's routes as it treats a redirect or a request to another origin.
 */
import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { READ } from './notifications';
import { expect, scriptFile, sinceVersion2, test, TOKEN } from './portal';

interface Received {
    readonly method: string | undefined;
    readonly url: string | undefined;
    readonly authorization: string | undefined;
}

class TestServer {
    readonly received: Received[] = [];
    readonly #server: Server;

    constructor(answer: (request: IncomingMessage, response: ServerResponse) => void) {
        this.#server = createServer((request, response) => {
            const { method, url, headers } = request;
            this.received.push({ method, url, authorization: headers.authorization });
            answer(request, response);
        });
    }

    async start(): Promise<string> {
        await new Promise<void>((resolve) => {
            this.#server.listen(0, '127.0.0.1', resolve);
        });
        return `http://127.0.0.1:${(this.#server.address() as AddressInfo).port}`;
    }

    stop(): void {
        this.#server.closeAllConnections();
        this.#server.close();
    }
}

function list(address: string): string {
    return `<notification-list oidc-url="/userinfo" notification-api-url="${address}"></notification-list>`;
}

test.describe('the ID token', () => {
    let api: TestServer;
    let portal: TestServer;
    let apiOrigin: string;
    let portalOrigin: string;

    test.beforeEach(async ({ scriptType }) => {
        api = new TestServer((_request, response) => {
            response.writeHead(200, {
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Headers': 'Authorization, Content-Type',
                'Content-Type': 'application/json',
            });
            response.end(JSON.stringify([READ]));
        });
        apiOrigin = await api.start();
        portal = new TestServer(({ url }, response) => {
            if (url === '/list.js') {
                response.writeHead(200, {
                    'Access-Control-Allow-Origin': '*',
                    'Content-Type': 'text/javascript',
                });
                response.end(readFileSync(scriptFile('notification-list'), 'utf8'));
            } else if (url === '/userinfo') {
                response.end(TOKEN);
            } else if (url === '/redirect') {
                response.writeHead(302, { Location: `${apiOrigin}/redirected` });
                response.end();
            } else if (url === '/api') {
                response.writeHead(200, {
                    'Access-Control-Allow-Origin': '*',
                    'Content-Type': 'application/json',
                });
                response.end(JSON.stringify([READ]));
            } else {
                const script = `<script src="/list.js" ${scriptType === 'module' ? 'type="module"' : 'defer'}></script>`;
                const variable = `<script>var origin = "${apiOrigin}";</script>`;
                const both = script + list('/api') + list(`${apiOrigin}/direct`);
                const bodies: Record<string, string> = {
                    '/direct-page': script + list(`${apiOrigin}/direct`),
                    '/redirect-page': script + list('/redirect'),
                    '/page': both,
                    '/page?variable': variable + both,
                    '/frame': `<iframe srcdoc='${both}'></iframe>`,
                    '/frame?variable': `<iframe srcdoc='${variable}${both}'></iframe>`,
                    '/sandbox': both,
                    '/sandbox?variable': variable + both,
                };
                response.writeHead(200, {
                    'Content-Type': 'text/html',
                    ...(url?.startsWith('/sandbox') && {
                        'Content-Security-Policy': 'sandbox allow-scripts',
                    }),
                });
                response.end(`<!doctype html><title>Portal</title>${bodies[url ?? ''] ?? ''}`);
            }
        });
        portalOrigin = await portal.start();
    });

    test.afterEach(() => {
        api.stop();
        portal.stop();
    });

    test('is not fetched for, or sent to, another origin', async ({ page }) => {
        sinceVersion2();
        await page.goto(`${portalOrigin}/direct-page`);
        await expect(page.getByRole('heading', { name: 'Book available' })).toBeVisible();
        // One simple request, without a preflight
        expect(api.received).toEqual([{ method: 'GET', url: '/direct', authorization: undefined }]);
        expect(portal.received.map(({ url }) => url)).not.toContain('/userinfo');
    });

    for (const [name, address, authorization] of [
        ['goes only to the origin of the page', '/page', `Bearer ${TOKEN}`],
        ['goes only to the origin of a frame with srcdoc', '/frame', `Bearer ${TOKEN}`],
        ['goes nowhere from a sandboxed page', '/sandbox', undefined],
    ] as const) {
        for (const query of ['', '?variable']) {
            test(`${name}${query && ', with a variable named origin'}`, async ({ page }) => {
                sinceVersion2();
                await page.goto(portalOrigin + address + query);
                const content = address === '/frame' ? page.frameLocator('iframe') : page;
                await expect(content.getByRole('heading', { name: 'Book available' })).toHaveCount(
                    2,
                );
                expect(portal.received).toContainEqual({
                    method: 'GET',
                    url: '/api',
                    authorization,
                });
                expect(api.received).toEqual([
                    { method: 'GET', url: '/direct', authorization: undefined },
                ]);
                expect(portal.received.some(({ url }) => url === '/userinfo')).toBe(
                    authorization !== undefined,
                );
            });
        }
    }

    test('does not follow a redirect to another origin', async ({ page }) => {
        sinceVersion2();
        await page.goto(`${portalOrigin}/redirect-page`);
        await expect(page.getByRole('heading', { name: 'Book available' })).toBeVisible();
        expect(portal.received).toContainEqual({
            method: 'GET',
            url: '/redirect',
            authorization: `Bearer ${TOKEN}`,
        });
        const gets = api.received.filter(({ method }) => method === 'GET');
        expect(gets).toEqual([{ method: 'GET', url: '/redirected', authorization: undefined }]);
    });
});
