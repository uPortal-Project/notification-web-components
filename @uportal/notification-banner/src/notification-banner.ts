import { css, html, LitElement, nothing, type PropertyDeclarations } from 'lit';
import type { SVGTemplateResult, TemplateResult } from 'lit';
import { infoIcon, warningIcon } from '../../../src/lib/icons';
import type { Notification, NotificationRequest } from '../../../src/lib/notifications-api';
import { notificationsMachine } from '../../../src/lib/notifications.machine';
import { flagProperty, textProperty } from '../../../src/lib/properties';
import { notificationHtml } from '../../../src/lib/notification-html';
import { sharedStyles } from '../../../src/lib/shared-styles';
import { ActorController } from '../../../src/state/actor-controller';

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
        userInfoApiUrl: textProperty('user-info-api-url', '/uPortal/api/v5-1/userinfo'),
        notificationApiUrl: textProperty(
            'notification-api-url',
            '/NotificationPortlet/api/v2/notifications',
        ),
        filter: textProperty('filter', ''),
        refresh: textProperty('refresh', '0'),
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
    declare userInfoApiUrl: string;
    declare notificationApiUrl: string;
    declare filter: string;
    declare refresh: string;
    declare notificationVariant: string;
    declare notificationIcon: string;
    declare notificationIconSize: string;

    readonly #notifications = new ActorController(this, notificationsMachine, {
        input: () => {
            this.#requested = JSON.stringify(this.#input);
            return this.#input;
        },
        selector: ({ context }) => context.notifications,
    });

    /** What the notifications were last asked for with. */
    #requested = '';

    constructor() {
        super();
        this.debug = false;
        this.userInfoApiUrl = '/uPortal/api/v5-1/userinfo';
        this.notificationApiUrl = '/NotificationPortlet/api/v2/notifications';
        this.filter = '';
        this.refresh = '0';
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
                credentials: 'include',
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
    }

    protected override render(): TemplateResult {
        return html`<div class="notification-banner">
            ${this.#notifications.selected.map((notification) => this.#alert(notification))}
        </div>`;
    }

    #alert({ title, body }: Notification): TemplateResult {
        const variant = VARIANTS.has(this.notificationVariant)
            ? this.notificationVariant
            : 'custom';
        const scale = iconScale(this.notificationIconSize);
        return html`<div class="alert alert-${variant}" part="alert" role="alert">
            <h4 part="heading" style="--icon-scale: ${scale}">
                ${ICONS[this.notificationIcon] ?? nothing} ${title}
            </h4>
            <span part="body">${body ? notificationHtml(body) : nothing}</span>
        </div>`;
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
