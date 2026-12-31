import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { dismissalKey, sessionDismissals } from './dismissals';

describe('sessionDismissals', () => {
    afterEach(() => {
        sessionStorage.clear();
    });

    it('keeps the dismissals of each person', () => {
        expect(sessionDismissals.read('pat')).toEqual([]);
        sessionDismissals.write('pat', ['a', 'b']);
        expect(sessionDismissals.read('pat')).toEqual(['a', 'b']);
        expect(sessionDismissals.read('sam')).toEqual([]);
    });

    it.each(['{', '5', '[5]'])('reads nothing from %s', (value) => {
        sessionDismissals.write('pat', ['a']);
        sessionStorage.setItem(sessionStorage.key(0) ?? '', value);
        expect(sessionDismissals.read('pat')).toEqual([]);
    });

    it('works without storage', () => {
        vi.stubGlobal('sessionStorage', undefined);
        sessionDismissals.write('pat', ['a']);
        expect(sessionDismissals.read('pat')).toEqual([]);
        vi.unstubAllGlobals();
    });
});

describe('dismissalKey', () => {
    it('is the id, or the text of a notification without one', () => {
        expect(dismissalKey({ id: 'a', title: 'A' })).toBe('a');
        expect(dismissalKey({ title: 'A', body: 'B' })).toBe('["A","B"]');
        expect(dismissalKey({ id: 5 })).toBe('5');
        expect(dismissalKey({ id: null })).toBe('["",""]');
    });
});
