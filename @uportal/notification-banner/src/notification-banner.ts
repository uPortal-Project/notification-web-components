import { css, html, LitElement, nothing, type PropertyDeclarations } from 'lit';
import type { SVGTemplateResult, TemplateResult } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import { repeat } from 'lit/directives/repeat.js';
import { infoIcon, warningIcon } from '../../../src/lib/icons';
import type { Notification, NotificationRequest } from '../../../src/lib/notifications-api';
import { notificationsMachine } from '../../../src/lib/notifications.machine';
import { flagProperty, textProperty } from '../../../src/lib/properties';
import { notificationHtml } from '../../../src/lib/notification-html';
import { sharedStyles } from '../../../src/lib/shared-styles';
import { ActorController } from '../../../src/state/actor-controller';
import { dismissalKey, sessionDismissals, type DismissalStore } from './dismissals';
import { dismissalsMachine } from './dismissals.machine';
import { bannerText } from './messages';

const VARIANTS = new Set([
    'info',
    'primary',
    'secondary',
    'success',
    'danger',
    'warning',
    'light',
    'dark',
]);

const ICONS: Readonly<Record<string, SVGTemplateResult>> = {
    info: infoIcon,
    'exclamation-triangle': warningIcon,
};

/** Font Awesome's sizes, as factors of the icon's normal size. */
const NAMED_SIZES: Readonly<Record<string, number>> = { xs: 0.75, sm: 0.875, lg: 4 / 3 };

function iconScale(size: string): number {
    const times = /^([1-9]|10)x$/.exec(size)?.[1];
    return times === undefined ? (NAMED_SIZES[size] ?? 1) : Number(times);
}

/**
 * Shows the user's notifications as banners, one below the other. docs/en/developer/COMPONENTS.md
 * describes its attributes, parts and custom properties.
 */
export class NotificationBanner extends LitElement {
    static override properties: PropertyDeclarations = {
        debug: flagProperty('debug'),
        tokenOrigins: textProperty('token-origins', ''),
        userInfoApiUrl: textProperty('user-info-api-url', '/uPortal/api/v5-1/userinfo'),
        notificationApiUrl: textProperty(
            'notification-api-url',
            '/NotificationPortlet/api/v2/notifications',
        ),
        filter: textProperty('filter', ''),
        refresh: textProperty('refresh', '0'),
        dismissible: flagProperty('dismissible'),
        notificationVariant: textProperty('notification-variant', 'info'),
        notificationIcon: textProperty('notification-icon', 'info'),
        notificationIconSize: textProperty('notification-icon-size', '1x'),
    };

    static override styles = [
        sharedStyles,
        css`
            .notification-banner {
                margin: var(--notif-banner-container-margin, 1rem);
                text-align: start;
                overflow-wrap: break-word;
            }

            .alert {
                position: relative;
                padding: 0.75rem 1.25rem;
                margin-block-end: 1rem;
                border: 1px solid var(--border);
                border-radius: 0.25rem;
                color: var(--text);
                background-color: var(--background);
            }

            .alert-info {
                --text: #0c5460;
                --background: #d1ecf1;
                --border: #bee5eb;
            }

            .alert-primary {
                --text: #004085;
                --background: #cce5ff;
                --border: #b8daff;
            }

            .alert-secondary {
                --text: #383d41;
                --background: #e2e3e5;
                --border: #d6d8db;
            }

            .alert-success {
                --text: #155724;
                --background: #d4edda;
                --border: #c3e6cb;
            }

            .alert-danger {
                --text: #721c24;
                --background: #f8d7da;
                --border: #f5c6cb;
            }

            .alert-warning {
                --text: #856404;
                --background: #fff3cd;
                --border: #ffeeba;
            }

            /* Bootstrap's #818182 is too light to read on this background */
            .alert-light {
                --text: #636464;
                --background: #fefefe;
                --border: #fdfdfe;
            }

            .alert-dark {
                --text: #1b1e21;
                --background: #d6d8d9;
                --border: #c6c8ca;
            }

            .alert-custom {
                --text: var(--notif-banner-body-text-color, white);
                --background: var(--notif-banner-bg-color, #6c6c6c);
                --border: var(--notif-banner-border-color, var(--background));
                border-radius: var(--notif-banner-border-radius, 0.25rem);
                margin: var(--notif-banner-item-margin, 1rem);
            }

            .alert-custom h4 {
                color: var(--notif-banner-heading-text-color, white);
                margin-block-start: 0;
            }

            /* Scrolls what is wider, with room for the outline of a link at the edge */
            .body {
                display: block;
                overflow: auto;
                padding: 4px;
                margin: -4px;
            }

            .body img {
                max-inline-size: 100%;
            }

            /* It no longer collapses with the margin of the heading */
            .body > div > p:first-child {
                margin-block-start: 0;
            }

            /* Focused only when the last alert is gone */
            .notification-banner:focus {
                outline: none;
            }

            .dismissible {
                padding-inline-end: 3.5rem;
            }

            .dismiss {
                position: absolute;
                inset-block-start: 0.5rem;
                inset-inline-end: 0.5rem;
                inline-size: 28px;
                block-size: 28px;
                padding: 0;
                border: 0;
                font-size: 24px;
                line-height: 1;
                background: transparent;
                color: inherit;
            }

            svg {
                display: inline-block;
                block-size: calc(2rem * var(--icon-scale));
                position: relative;
                inset-block-start: 0.1rem;
                vertical-align: -0.125em;
            }
        `,
    ];

    declare debug: boolean;
    declare tokenOrigins: string;
    declare userInfoApiUrl: string;
    declare notificationApiUrl: string;
    declare filter: string;
    declare refresh: string;
    declare dismissible: boolean;
    declare notificationVariant: string;
    declare notificationIcon: string;
    declare notificationIconSize: string;

    readonly #notifications = new ActorController(this, notificationsMachine, {
        input: () => {
            this.#requested = JSON.stringify(this.#input);
            return this.#input;
        },
        selector: ({ context }) => context,
        compare: (previous, next) => previous.notifications === next.notifications,
    });

    /** Where dismissals are kept; tests replace it before the element connects. */
    dismissals: DismissalStore = sessionDismissals;

    readonly #shown = new ActorController(this, dismissalsMachine, {
        input: () => ({ store: this.dismissals }),
    });

    /** The answer of the API that the dismissals were last applied to. */
    #loaded: readonly Notification[] | undefined;

    /** What the notifications were last asked for with. */
    #requested = '';

    constructor() {
        super();
        this.debug = false;
        this.tokenOrigins = '';
        this.userInfoApiUrl = '/uPortal/api/v5-1/userinfo';
        this.notificationApiUrl = '/NotificationPortlet/api/v2/notifications';
        this.filter = '';
        this.refresh = '0';
        this.dismissible = false;
        this.notificationVariant = 'info';
        this.notificationIcon = 'info';
        this.notificationIconSize = '1x';
    }

    get #input(): { request: NotificationRequest; refreshMs: number } {
        return {
            request: {
                notificationApiUrl: this.notificationApiUrl,
                filter: this.filter,
                userInfoApiUrl: this.userInfoApiUrl,
                debug: this.debug,
                tokenOrigins: this.tokenOrigins,
            },
            refreshMs: Number.parseInt(this.refresh, 10),
        };
    }

    protected override willUpdate(): void {
        // Also at the first update: the actor starts when the element connects, and a page can set
        // attributes and properties after that
        const requested = JSON.stringify(this.#input);
        if (requested !== this.#requested) {
            this.#requested = requested;
            this.#notifications.send({ type: 'request.changed', ...this.#input });
        }
        const { user, notifications } = this.#notifications.selected;
        if (notifications !== this.#loaded) {
            this.#loaded = notifications;
            this.#shown.send({ type: 'loaded', user, notifications });
        }
    }

    protected override render(): TemplateResult {
        if (!this.dismissible) {
            return html`<div class="notification-banner">
                ${this.#notifications.selected.notifications.map((notification) =>
                    this.#alert(notification),
                )}
            </div>`;
        }
        const { shown, last } = this.#shown.snapshot.context;
        // Keyed, so that the alerts below a dismissed one stay and are not announced again
        const counts = new Map<string, number>();
        const key = (notification: Notification): string => {
            const dismissal = dismissalKey(notification);
            const count = (counts.get(dismissal) ?? 0) + 1;
            counts.set(dismissal, count);
            return `${count} ${dismissal}`;
        };
        return html`<div class="notification-banner" tabindex="-1">
            ${repeat(shown, key, (notification) => this.#alert(notification))}
            <div class="visually-hidden" role="status">
                ${
                    last === undefined
                        ? nothing
                        : // Keyed: a screen reader announces the same text again only from a new node
                          keyed(
                              last,
                              html`<span>${bannerText(this, 'dismissed', last.title)}</span>`,
                          )
                }
            </div>
        </div>`;
    }

    #alert(notification: Notification): TemplateResult {
        const { title, body } = notification;
        const variant = VARIANTS.has(this.notificationVariant)
            ? this.notificationVariant
            : 'custom';
        const scale = iconScale(this.notificationIconSize);
        return html`<div
            class="alert alert-${variant}${this.dismissible ? ' dismissible' : ''}"
            part="alert"
            role="alert"
        >
            <h4 part="heading" style="--icon-scale: ${scale}">
                ${ICONS[this.notificationIcon] ?? nothing} ${title}
            </h4>
            <span class="body" part="body">${body ? notificationHtml(body) : nothing}</span>
            ${this.dismissible ? this.#dismissButton(notification) : nothing}
        </div>`;
    }

    #dismissButton(notification: Notification): TemplateResult {
        return html`<button
            type="button"
            class="dismiss"
            part="dismiss"
            aria-label=${bannerText(this, 'dismiss', notification.title)}
            @click=${() => this.#dismiss(notification)}
        >
            <span aria-hidden="true">&times;</span>
        </button>`;
    }

    /** Dismisses it, and moves the focus to the button that takes its place, if there is one. */
    async #dismiss(notification: Notification): Promise<void> {
        const index = this.#shown.snapshot.context.shown.indexOf(notification);
        this.#shown.send({ type: 'dismiss', key: dismissalKey(notification) });
        await this.updateComplete;
        const buttons = this.renderRoot.querySelectorAll<HTMLElement>('.dismiss');
        const next =
            buttons[Math.min(index, buttons.length - 1)] ??
            this.renderRoot.querySelector<HTMLElement>('.notification-banner');
        next?.focus();
    }
}

if (!customElements.get('notification-banner')) {
    customElements.define('notification-banner', NotificationBanner);
}

declare global {
    interface HTMLElementTagNameMap {
        'notification-banner': NotificationBanner;
    }
}
