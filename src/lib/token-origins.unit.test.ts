import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { mayReceiveToken } from './token-origins';

const ALLOWED = 'https://api.example.edu\n  https://news.example.edu:8443';

function onPage(address: string, base = address): void {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue(`blob:${new URL(address).origin}/1`);
    vi.stubGlobal('document', { baseURI: base });
}

beforeEach(() => {
    onPage('https://portal.test/uPortal/f/home');
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('mayReceiveToken', () => {
    it.each([
        '/api',
        'api?category=News',
        'https://portal.test/api',
        'HTTPS://PORTAL.test:443/api',
        '//portal.test/api',
        'https://api.example.edu/orgs',
        '//api.example.edu/orgs',
        ' https://api.example.edu:443/orgs',
        'https://news.example.edu:8443/feed',
    ])('allows %j', (url) => {
        expect(mayReceiveToken(url, ALLOWED)).toBe(true);
    });

    it.each([
        ['another scheme', 'http://portal.test/api'],
        ['another port', 'https://portal.test:8443/api'],
        ['a subdomain', 'https://sub.portal.test/api'],
        ['a longer name', 'https://portal.test.example.org/api'],
        ['an allowed name on another port', 'https://news.example.edu/feed'],
        ['an allowed name with another scheme', 'http://api.example.edu/orgs'],
        ['an allowed name with a port', 'https://api.example.edu:8443/orgs'],
        ['a subdomain of an allowed name', 'https://v2.api.example.edu/orgs'],
        ['another origin', 'https://other.example.org/feed'],
        ['another origin without a scheme', '//other.example.org/feed'],
        ['another origin with backslashes', '\\\\other.example.org\\feed'],
        ['another origin behind a tab', '/\t/other.example.org/feed'],
        ['another origin behind a user name', 'https://portal.test@other.example.org/'],
        ['a user name', 'https://user@portal.test/api'],
        ['a password', 'https://:secret@api.example.edu/orgs'],
        ['data', 'data:application/json,[]'],
        ['no address', 'https://'],
    ])('does not allow %s', (_name, url) => {
        expect(mayReceiveToken(url, ALLOWED)).toBe(false);
    });

    it('allows only the origin of the page without a list', () => {
        expect(mayReceiveToken('/api', '')).toBe(true);
        expect(mayReceiveToken('https://api.example.edu/orgs', '')).toBe(false);
    });

    it.each([
        '*',
        'https://*.example.edu',
        'https://api.example.edu/',
        'https://api.example.edu/orgs',
        'api.example.edu',
        'http://api.example.edu',
        'https://api.example.edu,https://news.example.edu',
        'null',
    ])('ignores the entry %s, and says so once', (entry) => {
        const error = vi.spyOn(console, 'error').mockReturnValue();
        const url = entry.startsWith('http:')
            ? 'http://api.example.edu/'
            : 'https://api.example.edu/';
        expect(mayReceiveToken(url, entry)).toBe(false);
        expect(mayReceiveToken(url, entry)).toBe(false);
        expect(error).toHaveBeenCalledOnce();
        expect(
            mayReceiveToken('https://good.example.edu/', `${entry} https://good.example.edu`),
        ).toBe(true);
    });

    it('tells the ports of a local portal apart', () => {
        onPage('http://localhost:8080/uPortal/');
        expect(mayReceiveToken('/api', '')).toBe(true);
        expect(mayReceiveToken('http://localhost:8081/api', '')).toBe(false);
    });

    it('allows nothing on a page without an origin', () => {
        onPage('https://portal.test/uPortal/');
        vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:null/1');
        expect(mayReceiveToken('/api', '')).toBe(false);
        expect(mayReceiveToken('data:application/json,[]', '')).toBe(false);
    });

    it('resolves an address as fetch does, against the base of the page', () => {
        onPage('https://portal.test/uPortal/', 'https://cdn.example.org/');
        expect(mayReceiveToken('/api', '')).toBe(false);
        expect(mayReceiveToken('https://portal.test/api', '')).toBe(true);
    });
});
