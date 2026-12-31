import { describe, expect, it } from 'vite-plus/test';
import { flagProperty, textProperty } from './properties';

function read(declaration: { converter?: unknown }, value: string | null): unknown {
    const { fromAttribute } = declaration.converter as {
        fromAttribute: (attribute: string | null) => unknown;
    };
    return fromAttribute(value);
}

describe('textProperty', () => {
    it('is the attribute, or the default without one', () => {
        const property = textProperty('filter', 'none');
        expect(property.attribute).toBe('filter');
        expect(read(property, 'maxPriority=2')).toBe('maxPriority=2');
        expect(read(property, '')).toBe('');
        expect(read(property, null)).toBe('none');
    });
});

describe('flagProperty', () => {
    it.each([
        ['', true],
        ['true', true],
        ['debug', true],
        ['false', false],
        [null, false],
    ])('reads %j as %j', (value, expected) => {
        expect(read(flagProperty('debug'), value)).toBe(expected);
    });
});
