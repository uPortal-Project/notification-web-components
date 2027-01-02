import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { FetchStub, json, NOTIFICATIONS, TOKEN, USER_INFO } from '../test-support/fetch-stub';
import {
    fetchNotifications,
    isRead,
    NotAuthorizedError,
    redirectAction,
    type NotificationRequest,
} from './notifications-api';

const REQUEST: NotificationRequest = {
    notificationApiUrl: NOTIFICATIONS,
    userInfoApiUrl: USER_INFO,
    debug: false,
    tokenOrigins: '',
};

function load(request: Partial<NotificationRequest> = {}) {
    return fetchNotifications({ ...REQUEST, ...request }, new AbortController().signal);
}

beforeEach(() => {
    vi.stubGlobal('window', { origin: 'https://portal.test' });
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:https://portal.test/1');
    vi.stubGlobal('document', { baseURI: 'https://portal.test/uPortal/' });
});

describe('fetchNotifications', () => {
    it('sends the ID token of the portal to the notification API', async () => {
        const server = new FetchStub().on(NOTIFICATIONS, () => json([{ id: 'a' }]));
        expect(await load()).toEqual({
            user: '',
            notifications: [{ id: 'a' }],
        });
        expect(server.urls).toEqual([USER_INFO, NOTIFICATIONS]);
        expect(server.requests[0]?.init.credentials).toBe('include');
        expect(server.requests[1]?.init).toMatchObject({
            credentials: 'same-origin',
            headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/jwt' },
        });
    });

    it.each([
        ['{"sub":"pat"}', 'pat'],
        ['{"sub":"????>>>>"}', '????>>>>'],
        ['{}', ''],
        ['null', ''],
    ])('reads the user from the token %s', async (claims, user) => {
        const payload = btoa(claims).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
        new FetchStub().on(USER_INFO, () => new Response(`header.${payload}.signature`));
        expect((await load()).user).toBe(user);
    });

    it('sends no token in debug mode', async () => {
        const server = new FetchStub();
        await load({ debug: true });
        expect(server.urls).toEqual([NOTIFICATIONS]);
        expect(server.requests[0]?.init.headers).not.toHaveProperty('Authorization');
    });

    it('asks another origin without a token, cookies or a header that needs a preflight', async () => {
        const url = 'https://api.example.edu/notifications';
        const server = new FetchStub().on(url, () => json([{ id: 'a' }]));
        expect(await load({ notificationApiUrl: url })).toEqual({
            user: '',
            notifications: [{ id: 'a' }],
        });
        expect(server.requests).toEqual([
            {
                url,
                address: url,
                init: {
                    credentials: 'same-origin',
                    headers: { Accept: 'application/json' },
                    signal: expect.any(AbortSignal) as unknown,
                },
            },
        ]);
    });

    it('keeps to the address it checked when the base of the page changes', async () => {
        const server = new FetchStub().on(USER_INFO, () => {
            vi.stubGlobal('document', { baseURI: 'https://cdn.example.org/' });
            return new Response(TOKEN);
        });
        await load();
        expect(server.requests[1]?.address).toBe(`https://portal.test${NOTIFICATIONS}`);
        expect(server.requests[1]?.init.headers).toHaveProperty('Authorization');
    });

    it('fails for an address that is none', async () => {
        const server = new FetchStub();
        await expect(load({ notificationApiUrl: 'https://' })).rejects.toThrow(TypeError);
        expect(server.urls).toEqual([]);
    });

    it('sends the token to another origin that the page allows', async () => {
        const url = 'https://api.example.edu/notifications';
        const server = new FetchStub().on(url, () => json([]));
        await load({ notificationApiUrl: url, tokenOrigins: 'https://api.example.edu' });
        expect(server.urls).toEqual([USER_INFO, url]);
        expect(server.requests[1]?.init).toMatchObject({
            credentials: 'same-origin',
            headers: { Authorization: `Bearer ${TOKEN}` },
        });
    });

    it('adds the filter to the query string', async () => {
        const server = new FetchStub();
        await load({ debug: true, filter: 'a=b' });
        await load({ debug: true, filter: 'a=b', notificationApiUrl: `${NOTIFICATIONS}?c=d` });
        await load({ debug: true, filter: '' });
        expect(server.urls).toEqual([
            `${NOTIFICATIONS}?a=b`,
            `${NOTIFICATIONS}?c=d&a=b`,
            NOTIFICATIONS,
        ]);
    });

    it.each([
        ['a failure', () => new Response('', { status: 401 })],
        ['a page instead of a token', () => new Response('<html>Sign in</html>')],
        ['no answer', () => Promise.reject(new TypeError('Failed to fetch'))],
    ])('is not authorized after %s from the userinfo endpoint', async (_name, respond) => {
        const server = new FetchStub().on(USER_INFO, respond);
        await expect(load()).rejects.toBeInstanceOf(NotAuthorizedError);
        expect(server.urls).toEqual([USER_INFO]);
    });

    it.each([
        ['a failure', () => new Response('', { status: 500 }), /answered 500/],
        ['another body', () => json({ notifications: [] }), /list of notifications/],
        ['a list of something else', () => json(['a']), /list of notifications/],
        ['a page', () => new Response('<html>'), SyntaxError],
    ])('fails after %s from the notification API', async (_name, respond, error) => {
        new FetchStub().on(NOTIFICATIONS, respond);
        await expect(load()).rejects.toThrow(error);
    });
});

describe('isRead', () => {
    it.each([
        [{ attributes: { READ: ['false'] } }, false],
        [{ attributes: { READ: ['true'] } }, true],
        [{ attributes: { READ: [] } }, true],
        [{ attributes: {} }, true],
        [{}, true],
    ])('says of %j: %j', (notification, read) => {
        expect(isRead(notification)).toBe(read);
    });
});

describe('redirectAction', () => {
    it('finds the action that redirects', () => {
        const action = { id: 'MarkAsReadAndRedirectAction', apiUrl: '/read' };
        expect(redirectAction({ availableActions: [{ id: 'other' }, action] })).toBe(action);
        expect(redirectAction({})).toBeUndefined();
    });
});
