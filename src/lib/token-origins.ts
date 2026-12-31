const reported = new Set<string>();

function parse(url: string, base?: string): URL | undefined {
    try {
        return new URL(url, base);
    } catch {
        return undefined;
    }
}

/** Whether an entry of `token-origins` is an https origin as `location.origin` would write it. */
function isOrigin(entry: string): boolean {
    const url = parse(entry);
    if (url?.protocol === 'https:' && url.origin === entry && !entry.includes('*')) {
        return true;
    }
    if (!reported.has(entry)) {
        reported.add(entry);
        console.error(`token-origins: "${entry}" is not an origin such as https://api.example.edu`);
    }
    return false;
}

/**
 * The origin of the page, or 'null', as the browser writes it into the address of a blob.
 * `window.origin` can be a variable of a script on the page, and `location.origin` is wrong in a
 * frame with srcdoc and on a sandboxed page.
 */
function pageOrigin(): string {
    const address = URL.createObjectURL(new Blob());
    URL.revokeObjectURL(address);
    return new URL(address).origin;
}

/**
 * Whether a request may carry the user's ID token: to the page's own origin, and to the https
 * origins that the page names in `token-origins`, separated by spaces. An address with a user name
 * or password never gets one.
 */
export function mayReceiveToken(url: string, tokenOrigins: string): boolean {
    const allowed = tokenOrigins.split(/\s+/).filter((entry) => entry !== '' && isOrigin(entry));
    // The base that fetch uses
    const target = parse(url, document.baseURI);
    return (
        target !== undefined &&
        target.username === '' &&
        target.password === '' &&
        // An address without an origin, such as data:, on a page without one
        target.origin !== 'null' &&
        (target.origin === pageOrigin() || allowed.includes(target.origin))
    );
}
