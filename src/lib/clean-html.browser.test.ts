import { html, render } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { server } from 'vite-plus/test/browser';
import { cleanHtml, type CleanHtmlOptions } from './clean-html';
import { notificationHtml } from './notification-html';

function cleaned(body: string, options?: CleanHtmlOptions): string {
    const container = document.createElement('div');
    container.append(cleanHtml(body, options));
    return container.innerHTML;
}

const KEPT = [
    'Pay <strong>today</strong>, <em>please</em><br>or tomorrow',
    '<p style="color: red;">Red <font color="green">and green</font></p>',
    '<a href="https://library.example/" target="_blank" rel="noopener noreferrer">Library</a>',
    '<a href="mailto:help@library.example">Mail</a> <a href="/uPortal/p/list?a=b">List</a>',
    '<ul><li>One</li></ul><table><tbody><tr><td colspan="2">Two</td></tr></tbody></table>',
    '<img src="/logo.png" alt="Logo" width="40">',
    '<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="">',
    '<p style="background-color: rgb(255, 238, 186); font-weight: bold; text-align: center;">Text</p>',
    '<img src="/logo.png" style="width: 40px; height: 20px;">',
    '<table style="width: 90%;"><tbody><tr><th style="width: 50%;">A</th><td style="height: 2em;">B</td></tr></tbody></table>',
    '<p style="font-style: italic; font-size: 20px;">Text</p>',
    '<form action="/answer"><input name="attributes"><input id="setAttribute"></form>',
    '<p>A</p><form name="body"><input name="q"></form><p>B</p>',
    '<p>A</p><img name="body" src="/a.png"><img name="body" src="/b.png">',
    '<form style="color: red;"><input name="style"><input name="matches"></form>',
    '<form action="/answer" method="POST"><input type="checkbox" name="agree" value="yes"></form>',
    '<label for="why">Why</label><textarea id="why" name="why" rows="2">Because</textarea>',
    '<form action="/answer" target="_self"><input name="a"></form>',
    '<select name="when"><option value="1" selected="">Now</option></select>',
    '<input name="title"><input name="name"><input name="action">',
    '5 &lt; 6 &amp; 7',
];

const REMOVED = [
    ['a script', '<script>void 0</script>Text', 'Text'],
    ['a stylesheet', '<style>p { color: red }</style>Text', 'Text'],
    ['a frame', '<iframe src="/frame"></iframe>Text', 'Text'],
    ['a drawing', '<svg><circle r="1"></circle></svg>Text', 'Text'],
    ['a comment', '<!-- comment -->Text', 'Text'],
    ['an event handler', '<p onclick="void 0">Text</p>', '<p>Text</p>'],
    ['classes and data', '<p class="a" data-b="c" part="d">Text</p>', '<p>Text</p>'],
    ['the address of a script', '<a href="javascript:void 0">Text</a>', '<a>Text</a>'],
    ['another scheme', '<a href="ftp://library.example/">Text</a>', '<a>Text</a>'],
    [
        'the action of a form with another scheme',
        '<form action="mailto:help@library.example"><input name="a"></form>',
        '<form><input name="a"></form>',
    ],
    [
        'other styles',
        '<p style="color: red; position: fixed; z-index: 9; margin: -1em; --a: 1; width: 9em">Text</p>',
        '<p style="color: red;">Text</p>',
    ],
    [
        'a style with nothing left',
        '<p style="position: absolute; inset: 0">Text</p>',
        '<p>Text</p>',
    ],
    [
        'the image of a background, but not its color',
        '<p style="background: url(/tile.png) red">Text</p>',
        '<p style="background-color: red;">Text</p>',
    ],
    ['a style with a variable', '<p style="color: var(--a)">Text</p>', '<p>Text</p>'],
    [
        'the address of an image with another scheme',
        '<img src="ftp://library.example/a.png">',
        '<img>',
    ],
    ['data that is no image', '<img src="data:text/html,Text">', '<img>'],
    [
        'the address of an image button with another scheme',
        '<input type="image" src="ftp://library.example/a.png">',
        '<input type="image">',
    ],
    ['another relation', '<a href="/list" rel="opener">Text</a>', '<a href="/list">Text</a>'],
    [
        'the name of the window for a form',
        '<form action="/answer" target="other"><input name="a"></form>',
        '<form action="/answer" target="_blank"><input name="a"></form>',
    ],
    [
        'only the tag of an unknown element',
        '<p>Read <o:p>this</o:p> <nobr>now</nobr>, <x-note>please</x-note></p>',
        '<p>Read this now, please</p>',
    ],
    ['only the tag of a picture', '<picture><img src="/a.png"></picture>', '<img src="/a.png">'],
    [
        'an action whatever the names of the fields',
        '<form action="mailto:help@library.example"><input name="getAttribute"></form>',
        '<form><input name="getAttribute"></form>',
    ],
] as const;

// Safari has no Sanitizer API yet (https://webkit.org/b/303808)
const CLEANERS = server.browser === 'webkit' ? ['DOMPurify'] : ['the Sanitizer API', 'DOMPurify'];

it('has a Sanitizer API in every browser but Safari', () => {
    expect('Sanitizer' in window).toBe(server.browser !== 'webkit');
});

describe.each(CLEANERS)('cleanHtml with %s', (cleaner) => {
    function useCleaner(): void {
        if (cleaner === 'DOMPurify') {
            vi.stubGlobal('Sanitizer', undefined);
        } else {
            expect(window).toHaveProperty('Sanitizer');
        }
    }

    it.each(KEPT)('keeps %s', (body) => {
        useCleaner();
        expect(cleaned(body)).toBe(body);
    });

    it.each(REMOVED)('removes %s', (_name, body, clean) => {
        useCleaner();
        expect(cleaned(body)).toBe(clean);
    });

    it('keeps underlined text', () => {
        useCleaner();
        const container = document.createElement('div');
        container.append(cleanHtml('<p style="text-decoration: underline dotted red">Text</p>'));
        const style = container.querySelector('p')?.style;
        expect(style?.textDecorationLine).toBe('underline');
        expect(style?.textDecorationStyle).toBe('dotted');
        expect(style?.textDecorationColor).toBe('red');
    });

    it('returns nodes that are not yet part of the page, so that no image loads', () => {
        useCleaner();
        expect(cleanHtml('<img src="/a.png">').ownerDocument).not.toBe(document);
    });

    it('treats a form the same whatever the names of its fields', () => {
        useCleaner();
        const names = new Set<string>();
        for (
            let prototype: object | null = HTMLFormElement.prototype;
            prototype !== null;
            prototype = Object.getPrototypeOf(prototype) as object | null
        ) {
            Object.getOwnPropertyNames(prototype).forEach((name) => names.add(name));
        }
        expect(names).toContain('getAttribute');
        for (const name of names) {
            const fields = `<input name="${name}"><input name="${name}">`;
            const body = `<form action="mailto:help@library.example" target="other" style="color: red; margin: 0">${fields}</form>`;
            expect(cleaned(body)).toBe(
                `<form target="_blank" style="color: red;">${fields}</form>`,
            );
            expect(cleaned(body, { fieldsOnly: true })).toBe(fields);
        }
    });

    it('can leave out a form and keep its fields', () => {
        useCleaner();
        const body = '<form action="/other">Name <input name="a"></form>';
        expect(cleaned(body, { fieldsOnly: true })).toBe('Name <input name="a">');
        expect(cleaned('<form><input name="setAttribute"></form>', { fieldsOnly: true })).toBe(
            '<input name="setAttribute">',
        );
    });
});

describe('notificationHtml', () => {
    const container = document.createElement('div');

    afterEach(() => {
        render(null, container);
    });

    it('keeps the nodes, and what the user typed, until the body changes', () => {
        const show = (body: string) => {
            render(html`${notificationHtml(body)}`, container);
        };
        show('<input name="a">');
        const input = container.querySelector('input');
        show('<input name="a">');
        expect(container.querySelector('input')).toBe(input);
        show('<form><input name="remove"></form>');
        show('<input name="b">');
        expect(container.querySelector('input')?.name).toBe('b');
        expect(container.querySelectorAll('input')).toHaveLength(1);
    });

    it('scrolls a table, but not one inside another or one that floats', () => {
        const body =
            '<table id="outer"><tr><td><table id="inner"></table></td></tr></table><table id="float" align="right"></table>';
        render(html`${notificationHtml(body)}`, container);
        const scrolling = Array.from(container.querySelectorAll('table'), ({ id, parentElement }) =>
            parentElement?.style.overflowX === 'auto' ? id : undefined,
        );
        expect(scrolling).toEqual(['outer', undefined, undefined]);
    });
});
