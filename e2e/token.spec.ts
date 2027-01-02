/**
 * Which origin gets the ID token. The servers here are real ones, because a browser doesn't
 * treat the answers of Playwright's routes as it treats a redirect or a request to another origin.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { createServer as createSecureServer } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { QUESTION, READ } from './notifications';
import { expect, scriptFile, sinceVersion2, test, TOKEN } from './portal';

interface Received {
    readonly method: string | undefined;
    readonly url: string | undefined;
    readonly authorization: string | undefined;
}

type Answer = (request: IncomingMessage, response: ServerResponse) => void;

/** A key and a certificate for this run. The browser is told to accept it. */
function temporaryCertificate(): { key: string; cert: string } {
    const folder = mkdtempSync(join(tmpdir(), 'certificate-'));
    const [keyFile, certFile] = [join(folder, 'key.pem'), join(folder, 'cert.pem')];
    try {
        const options = '-x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=127.0.0.1'.split(' ');
        execFileSync('openssl', ['req', ...options, '-keyout', keyFile, '-out', certFile], {
            stdio: 'ignore',
        });
        return { key: readFileSync(keyFile, 'utf8'), cert: readFileSync(certFile, 'utf8') };
    } finally {
        rmSync(folder, { recursive: true });
    }
}

class TestServer {
    readonly received: Received[] = [];
    /** The addresses that were answered with a redirect. */
    readonly redirected: (string | undefined)[] = [];
    readonly #scheme: 'http' | 'https';
    readonly #server: Server;

    constructor(answer: Answer, scheme: 'http' | 'https' = 'http') {
        const listener: Answer = (request, response) => {
            const { method, url, headers } = request;
            this.received.push({ method, url, authorization: headers.authorization });
            answer(request, response);
            if (response.statusCode === 302) {
                this.redirected.push(url);
            }
        };
        this.#scheme = scheme;
        this.#server =
            scheme === 'http'
                ? createServer(listener)
                : createSecureServer(temporaryCertificate(), listener);
    }

    async start(): Promise<string> {
        await new Promise<void>((resolve) => {
            this.#server.listen(0, '127.0.0.1', resolve);
        });
        return `${this.#scheme}://127.0.0.1:${(this.#server.address() as AddressInfo).port}`;
    }

    stop(): void {
        this.#server.closeAllConnections();
        this.#server.close();
    }
}

function list(address: string, tokenOrigins = ''): string {
    return `<notification-list oidc-url="/userinfo" notification-api-url="${address}" token-origins="${tokenOrigins}"></notification-list>`;
}

/** Lets a page on any origin read an answer, and send the headers of the components. */
const CORS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
};

test.describe('the ID token', () => {
    test.use({ ignoreHTTPSErrors: true });

    let api: TestServer;
    let portal: TestServer;
    /** An API on another origin, which redirects to `api`. */
    let redirecting: TestServer;
    let apiOrigin: string;
    let redirectingOrigin: string;
    let portalOrigin: string;

    test.beforeEach(async ({ scriptType }) => {
        api = new TestServer((_request, response) => {
            response.writeHead(200, {
                ...CORS,
                'Content-Type': 'application/json',
            });
            response.end(JSON.stringify([READ]));
        });
        apiOrigin = await api.start();
        redirecting = new TestServer(({ method }, response) => {
            // A preflight can't be redirected
            response.writeHead(method === 'OPTIONS' ? 204 : 302, {
                ...CORS,
                ...(method !== 'OPTIONS' && { Location: `${apiOrigin}/redirected` }),
            });
            response.end();
        }, 'https');
        redirectingOrigin = await redirecting.start();
        portal = new TestServer(({ url }, response) => {
            if (url === '/list.js' || url === '/modal.js') {
                response.writeHead(200, {
                    'Access-Control-Allow-Origin': '*',
                    'Content-Type': 'text/javascript',
                });
                response.end(readFileSync(scriptFile(`notification-${url.slice(1, -3)}`), 'utf8'));
            } else if (url === '/userinfo') {
                response.end(TOKEN);
            } else if (url === '/question') {
                const action = { id: 'accept', label: 'Accept', apiUrl: '/redirect' };
                response.writeHead(200, { 'Content-Type': 'application/json' });
                response.end(JSON.stringify([{ ...QUESTION, availableActions: [action] }]));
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
                const load = scriptType === 'module' ? 'type="module"' : 'defer';
                const script = `<script src="/list.js" ${load}></script>`;
                const variable = `<script>var origin = "${apiOrigin}";</script>`;
                const both = script + list('/api') + list(`${apiOrigin}/direct`);
                const bodies: Record<string, string> = {
                    '/direct-page': script + list(`${apiOrigin}/direct`),
                    '/redirect-page': script + list('/redirect'),
                    '/allowed-redirect-page':
                        script + list(`${redirectingOrigin}/allowed`, redirectingOrigin),
                    '/modal-page': `<script src="/modal.js" ${load}></script><notification-modal user-info-api-url="/userinfo" notification-api-url="/question"></notification-modal>`,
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
        redirecting.stop();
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

    test('does not follow a redirect from an allowed origin to another one', async ({ page }) => {
        sinceVersion2();
        await page.goto(`${portalOrigin}/allowed-redirect-page`);
        await expect(page.getByRole('heading', { name: 'Book available' })).toBeVisible();
        const [first, second] = [redirecting, api].map(({ received }) =>
            received.filter(({ method }) => method === 'GET'),
        );
        expect(first).toEqual([
            { method: 'GET', url: '/allowed', authorization: `Bearer ${TOKEN}` },
        ]);
        expect(second).toEqual([{ method: 'GET', url: '/redirected', authorization: undefined }]);
    });

    test('is not in the request of an action, which stays on the origin', async ({ page }) => {
        sinceVersion2();
        await page.goto(`${portalOrigin}/modal-page`);
        const failure = page.waitForEvent('console', (message) => message.type() === 'error');
        await page.getByRole('button', { name: 'Accept' }).click();
        await failure;
        expect(portal.received).toContainEqual({
            method: 'GET',
            url: '/question',
            authorization: `Bearer ${TOKEN}`,
        });
        expect(portal.received).toContainEqual({
            method: 'POST',
            url: '/redirect',
            authorization: undefined,
        });
        expect(portal.redirected).toEqual(['/redirect']);
        expect(api.received).toEqual([]);
    });
});
