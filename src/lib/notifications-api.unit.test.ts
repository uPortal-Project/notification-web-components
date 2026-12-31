import { describe, expect, it } from 'vite-plus/test';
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
    credentials: 'same-origin',
};

function load(request: Partial<NotificationRequest> = {}) {
    return fetchNotifications({ ...REQUEST, ...request }, new AbortController().signal);
}

describe('fetchNotifications', () => {
    it('sends the ID token of the portal to the notification API', async () => {
        const server = new FetchStub().on(NOTIFICATIONS, () => json([{ id: 'a' }]));
        expect(await load({ credentials: 'include' })).toEqual({
            user: '',
            notifications: [{ id: 'a' }],
        });
        expect(server.urls).toEqual([USER_INFO, NOTIFICATIONS]);
        expect(server.requests[0]?.init.credentials).toBe('include');
        expect(server.requests[1]?.init).toMatchObject({
            credentials: 'include',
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
