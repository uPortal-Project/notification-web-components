import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { postTo, safeAction, safeLink } from './safe-url';

describe('safeLink and safeAction', () => {
    it.each([
        ['/uPortal/p/list?a=b#c', true, true],
        ['list', true, true],
        ['//library.example/book', true, true],
        ['https://library.example/book', true, true],
        ['HTTP://library.example/book', true, true],
        ['mailto:help@library.example', true, false],
        ['tel:+15550100', true, false],
        ['javascript:void 0', false, false],
        ['data:text/plain,x', false, false],
        ['ftp://library.example/', false, false],
        ['https://', false, false],
        [' ', false, false],
        [null, false, false],
        [undefined, false, false],
        // The API is JSON from other systems
        [5 as unknown as string, false, false],
    ])('%j: link %j, action %j', (value, link, action) => {
        expect(safeLink(value)).toBe(link ? value : undefined);
        expect(safeAction(value)).toBe(action ? value : undefined);
    });
});

describe('postTo', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('posts an empty form to the address', () => {
        const forms: Record<string, unknown>[] = [];
        vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(function submit(
            this: HTMLFormElement,
        ) {
            const { method, target, isConnected } = this;
            forms.push({ action: this.getAttribute('action'), method, target, isConnected });
        });
        postTo('/read/1', '_blank');
        expect(forms).toEqual([
            { action: '/read/1', method: 'post', target: '_blank', isConnected: true },
        ]);
        expect(document.querySelector('form')).toBeNull();
    });

    it('reports an address that it does not post to', () => {
        const submit = vi.spyOn(HTMLFormElement.prototype, 'submit').mockReturnValue();
        const error = vi.spyOn(console, 'error').mockReturnValue();
        postTo('javascript:void 0', '_self');
        expect(submit).not.toHaveBeenCalled();
        expect(error).toHaveBeenCalledOnce();
    });
});
