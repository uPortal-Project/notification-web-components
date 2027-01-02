/** The first match in an element's shadow root; a missing one fails the test. */
// oxlint-disable-next-line typescript/no-unnecessary-type-parameters -- names the element for the caller
export function find<T extends Element = HTMLElement>(element: Element, selector: string): T {
    const found = element.shadowRoot?.querySelector<T>(selector);
    if (!found) {
        throw new Error(`nothing matches ${selector}`);
    }
    return found;
}

/** All matches in an element's shadow root. */
export function findAll(element: Element, selector: string): HTMLElement[] {
    return [...(element.shadowRoot?.querySelectorAll<HTMLElement>(selector) ?? [])];
}

/** The text of an element, with its whitespace collapsed. */
export function textOf(element: Element | null | undefined): string {
    return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}
