import DOMPurify from 'dompurify';
import { safeAction, safeImage, safeLink } from './safe-url';

function words(...lines: string[]): string[] {
    return lines.flatMap((line) => line.split(' '));
}

const ELEMENTS = words(
    // Text
    'a abbr b bdi bdo big br cite code del dfn em font i ins kbd mark q s samp small span strike',
    'strong sub sup time tt u var wbr',
    // Structure
    'address article aside blockquote center dd details div dl dt figcaption figure footer h1 h2 h3',
    'h4 h5 h6 header hr img li main nav ol p pre section summary ul',
    'caption table tbody td tfoot th thead tr',
    // Forms
    'button datalist fieldset input label legend meter optgroup option output progress select',
    'textarea',
);

const ATTRIBUTES = words(
    'cite color datetime dir lang open reversed start style title',
    'align alt border cellpadding cellspacing colspan headers height href rowspan scope src',
    'target valign width',
    'action autocomplete checked cols disabled enctype for id list max maxlength method min',
    'minlength multiple name pattern placeholder readonly required rows selected size step type',
    'value',
);

/** Elements that go together with what is in them. Of any other element only the tag goes. */
const DROPPED = words(
    'audio colgroup embed head iframe math noembed noframes noscript object plaintext script style',
    'svg template title video xmp',
);

/** The parts of a `style` attribute that stay: how text looks, but not where anything is. */
const STYLES = words(
    'color background-color font-size font-style font-weight text-align text-decoration',
    'text-decoration-color text-decoration-line text-decoration-style',
);

const SIZES = ['width', 'height'];

const WITH_SIZES = 'img, table, td, th';

export interface CleanHtmlOptions {
    /** Leaves out `<form>` tags but keeps what is in them, for HTML inside another form. */
    readonly fieldsOnly?: boolean;
}

/** The part of the HTML Sanitizer API used here, which TypeScript's DOM types don't have yet. */
interface SanitizingElement extends HTMLElement {
    setHTML(
        html: string,
        options: {
            sanitizer: {
                elements: string[];
                attributes: string[];
                replaceWithChildrenElements: string[];
                comments: boolean;
                dataAttributes: boolean;
            };
        },
    ): void;
}

/** Chrome had an earlier form of the API behind a flag, without this method. */
function hasSanitizer(element: HTMLElement): element is SanitizingElement {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- not in the DOM types yet
    const { Sanitizer } = window as unknown as { Sanitizer?: { prototype: object } };
    return (
        Sanitizer !== undefined &&
        'replaceElementWithChildren' in Sanitizer.prototype &&
        'setHTML' in element
    );
}

/** The elements in the HTML that are not allowed, but whose content is wanted. */
function unwrapped(container: HTMLElement, html: string, elements: string[]): string[] {
    container.innerHTML = html;
    // A field of a form can hide these properties of it, so they are read from the prototype
    const names = Array.from(container.querySelectorAll('*'), (element) =>
        Reflect.get(Element.prototype, 'namespaceURI', element) === container.namespaceURI
            ? Reflect.get(Element.prototype, 'localName', element)
            : '',
    );
    return [...new Set(names)].filter(
        (name) => name !== '' && !elements.includes(name) && !DROPPED.includes(name),
    );
}

const NAMES = ['name', 'id'];

/**
 * Gives fields other names while DOMPurify works, and returns the real ones. It drops a form with
 * all its fields when one of them has the name of a method that it needs, such as "setAttribute".
 */
function replaceNames(container: HTMLElement): string[] {
    const names: string[] = [];
    for (const element of container.querySelectorAll('[name], [id]')) {
        for (const attribute of NAMES) {
            const name = Element.prototype.getAttribute.call(element, attribute);
            if (name !== null) {
                Element.prototype.setAttribute.call(element, attribute, `n${names.length}`);
                names.push(name);
            }
        }
    }
    return names;
}

function restoreNames(cleaned: DocumentFragment, names: readonly string[]): void {
    for (const element of cleaned.querySelectorAll('[name], [id]')) {
        for (const attribute of NAMES) {
            const replaced = Element.prototype.getAttribute.call(element, attribute);
            const name = names[Number(replaced?.slice(1))];
            if (replaced !== null && name !== undefined) {
                Element.prototype.setAttribute.call(element, attribute, name);
            }
        }
    }
}

function sanitize(html: string, elements: string[]): DocumentFragment {
    // In a document of its own nothing loads or runs before the cleaning is done
    const inert = document.implementation.createHTMLDocument();
    const container = inert.createElement('div');
    if (hasSanitizer(container)) {
        const replaceWithChildrenElements = unwrapped(container, html, elements);
        container.setHTML(html, {
            sanitizer: {
                elements,
                attributes: ATTRIBUTES,
                replaceWithChildrenElements,
                comments: false,
                dataAttributes: false,
            },
        });
        // Not one of the page, where an image loads before its address is checked
        const cleaned = container.ownerDocument.createDocumentFragment();
        cleaned.append(...container.childNodes);
        return cleaned;
    }
    // Safari has no Sanitizer API yet (https://webkit.org/b/303808). Without this branch the
    // library can go.
    // Read once: an element named "body" can hide it
    const { body } = inert;
    body.innerHTML = html;
    const names = replaceNames(body);
    const cleaned = DOMPurify.sanitize(body, {
        ALLOWED_TAGS: elements,
        ALLOWED_ATTR: ATTRIBUTES,
        FORBID_CONTENTS: DROPPED,
        ALLOW_ARIA_ATTR: false,
        ALLOW_DATA_ATTR: false,
        // It would drop fields with names such as "title", to protect properties of the document
        // that elements in a shadow root don't hide
        SANITIZE_DOM: false,
        RETURN_DOM_FRAGMENT: true,
    });
    if (cleaned === null) {
        return document.createDocumentFragment();
    }
    restoreNames(cleaned, names);
    return cleaned;
}

/** Removes an address that is not wanted. A field can hide the methods of its form. */
function checkAddress(
    element: Element,
    name: 'href' | 'action' | 'src',
    safe: (address: string | null) => string | undefined,
): void {
    if (safe(Element.prototype.getAttribute.call(element, name)) === undefined) {
        Element.prototype.removeAttribute.call(element, name);
    }
}

/** Leaves only the styles in the lists above, with plain values and colors. */
function checkStyle(element: Element): void {
    const { style } = document.createElement('span');
    style.cssText = Element.prototype.getAttribute.call(element, 'style') ?? '';
    const allowed = Element.prototype.matches.call(element, WITH_SIZES)
        ? [...STYLES, ...SIZES]
        : STYLES;
    for (const name of Array.from(style)) {
        const functions = style.getPropertyValue(name).replaceAll(/\b(?:rgb|hsl)a?\(/gi, '');
        if (!allowed.includes(name) || functions.includes('(')) {
            style.removeProperty(name);
        }
    }
    if (style.length === 0) {
        Element.prototype.removeAttribute.call(element, 'style');
    } else {
        Element.prototype.setAttribute.call(element, 'style', style.cssText);
    }
}

/**
 * Turns HTML from another system into nodes that are safe to show: formatting, links, images,
 * tables and form fields. The browser's Sanitizer API cleans it, or DOMPurify where there is none,
 * with the same lists. Links, images and forms keep only the addresses that safe-url.ts accepts.
 */
export function cleanHtml(
    html: string,
    { fieldsOnly = false }: CleanHtmlOptions = {},
): DocumentFragment {
    const fragment = sanitize(html, fieldsOnly ? ELEMENTS : [...ELEMENTS, 'form']);
    for (const link of fragment.querySelectorAll('a[href]')) {
        checkAddress(link, 'href', safeLink);
        if (link.hasAttribute('target')) {
            link.setAttribute('rel', 'noopener noreferrer');
        }
    }
    for (const image of fragment.querySelectorAll('[src]')) {
        checkAddress(image, 'src', safeImage);
    }
    for (const element of fragment.querySelectorAll('[style]')) {
        checkStyle(element);
    }
    for (const form of fragment.querySelectorAll('form[action]')) {
        checkAddress(form, 'action', safeAction);
    }
    for (const form of fragment.querySelectorAll('form[target]')) {
        const target = Element.prototype.getAttribute.call(form, 'target') ?? '';
        if (!/^_(?:self|parent|top)$/i.test(target)) {
            // A new tab without a link back to this page.
            Element.prototype.setAttribute.call(form, 'target', '_blank');
        }
    }
    return fragment;
}
