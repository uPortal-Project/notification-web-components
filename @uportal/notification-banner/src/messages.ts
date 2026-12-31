interface BannerMessages {
    /** The name of the button. */
    readonly dismiss: string;
    /** What it did, for screen readers. */
    readonly dismissed: string;
    /** Puts the title of the notification behind one of them, if it has one. */
    readonly separator: string;
}

const ENGLISH: BannerMessages = { dismiss: 'Dismiss', dismissed: 'Dismissed', separator: ': ' };

/** Besides English, the languages that uPortal's own components have. */
const TRANSLATIONS: Readonly<Record<string, BannerMessages>> = {
    es: { dismiss: 'Descartar', dismissed: 'Descartado', separator: ': ' },
    fr: { dismiss: 'Ignorer', dismissed: 'Ignoré', separator: ' : ' },
};

/** The texts in the language of the page around the element (`lang`), else in English. */
function bannerMessages(element: Element): BannerMessages {
    const language = Object.keys(TRANSLATIONS).find((code) => element.matches(`:lang(${code})`));
    return TRANSLATIONS[language ?? ''] ?? ENGLISH;
}

/** The text for a notification, such as "Dismiss: Exam moved". */
export function bannerText(
    element: Element,
    text: 'dismiss' | 'dismissed',
    title: string | null | undefined,
): string {
    const messages = bannerMessages(element);
    return title ? `${messages[text]}${messages.separator}${title}` : messages[text];
}
