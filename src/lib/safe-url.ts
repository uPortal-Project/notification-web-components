const LINK_PROTOCOLS = ['http:', 'https:', 'mailto:', 'tel:'];
const FORM_PROTOCOLS = ['http:', 'https:'];

function withProtocol(
    value: string | null | undefined,
    protocols: readonly string[],
): string | undefined {
    if (typeof value !== 'string' || value.trim() === '') {
        return undefined;
    }
    try {
        return protocols.includes(new URL(value, document.baseURI).protocol) ? value : undefined;
    } catch {
        return undefined;
    }
}

/** The address of a link, unless it is empty or has a scheme that a link shouldn't have. */
export function safeLink(value: string | null | undefined): string | undefined {
    return withProtocol(value, LINK_PROTOCOLS);
}

/** The address of an image: http(s), or an image in the address itself. */
export function safeImage(value: string | null | undefined): string | undefined {
    const address = withProtocol(value, [...FORM_PROTOCOLS, 'data:']);
    return address !== undefined &&
        /^data:(?!image\/)/i.test(new URL(address, document.baseURI).href)
        ? undefined
        : address;
}

/** The address a form may be posted to, unless it is empty or not http(s). */
export function safeAction(value: string | null | undefined): string | undefined {
    return withProtocol(value, FORM_PROTOCOLS);
}

/** Posts an empty form to an address, in this tab or a new one, and so navigates there. */
export function postTo(address: string | null | undefined, target: '_self' | '_blank'): void {
    const action = safeAction(address);
    if (action === undefined) {
        console.error(`notification action without a usable address: ${String(address)}`);
        return;
    }
    const form = document.createElement('form');
    form.action = action;
    form.method = 'POST';
    form.target = target;
    form.hidden = true;
    document.body.append(form);
    form.submit();
    form.remove();
}
