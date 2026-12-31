import { vi } from 'vite-plus/test';

/** One request a stubbed fetch received. */
export interface RecordedRequest {
    /** Without the origin, if it is the one of the page. */
    readonly url: string;
    /** The address exactly as fetch got it. */
    readonly address: string;
    readonly init: RequestInit;
}

type Responder = () => Response | Promise<Response>;

export const TOKEN = 'header.payload.signature';
export const USER_INFO = '/uPortal/api/v5-1/userinfo';
export const NOTIFICATIONS = '/NotificationPortlet/api/v2/notifications';

export function json(body: unknown, status = 200): Response {
    return Response.json(body, { status });
}

/**
 * Replaces the global fetch with canned responses (restored after each test by `unstubGlobals`).
 * The portal gives a token, and an empty list of notifications unless a test says otherwise. A
 * path matches the request URL without its query string; other requests answer 404.
 */
export class FetchStub {
    readonly requests: RecordedRequest[] = [];
    readonly #routes = new Map<string, Responder>([
        [USER_INFO, () => new Response(TOKEN)],
        [NOTIFICATIONS, () => json([])],
    ]);

    constructor() {
        // The origin of the page, whose addresses are recorded without it
        const { origin } = window;
        vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
            init.signal?.throwIfAborted();
            const local = url.startsWith(`${origin}/`) ? url.slice(origin.length) : url;
            this.requests.push({ url: local, address: url, init });
            const path = local.split('?')[0] ?? '';
            const respond = this.#routes.get(path) ?? (() => new Response('', { status: 404 }));
            return respond();
        });
    }

    on(path: string, respond: Responder): this {
        this.#routes.set(path, respond);
        return this;
    }

    get urls(): string[] {
        return this.requests.map(({ url }) => url);
    }
}
