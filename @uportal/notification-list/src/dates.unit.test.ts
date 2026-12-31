import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { dueDate } from './dates';

describe('dueDate', () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: new Date(2026, 5, 15, 12) });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it.each([
        [new Date(2026, 5, 16, 12), 'Due on 06/16/2026', false],
        [new Date(2026, 5, 13, 12), 'Due 2 days ago on 06/13/2026', true],
        [new Date(2011, 7, 9, 12), 'Due almost 15 years ago on 08/09/2011', true],
    ])('says of %s: %s', (date, text, past) => {
        expect(dueDate({ time: date.getTime() })).toEqual({ text, past });
    });

    it.each([[undefined], [null], [{ time: Number.NaN }]])('says nothing of %j', (date) => {
        expect(dueDate(date)).toBeUndefined();
    });
});
