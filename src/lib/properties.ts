import type { ComplexAttributeConverter, PropertyDeclaration } from 'lit';

/** A text property that has its default while the attribute is missing. */
export function textProperty(attribute: string, fallback: string): PropertyDeclaration<string> {
    const converter: ComplexAttributeConverter<string> = {
        fromAttribute: (value) => value ?? fallback,
    };
    return { attribute, converter };
}

/**
 * A flag. `debug`, `debug=""` and `debug="true"` turn it on and `debug="false"` turns it off, as
 * portlet definitions write them.
 */
export function flagProperty(attribute: string): PropertyDeclaration<boolean> {
    const converter: ComplexAttributeConverter<boolean> = {
        fromAttribute: (value) => value !== null && value !== 'false',
    };
    return { attribute, converter };
}
