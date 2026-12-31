import { css, html, LitElement, nothing, type PropertyDeclarations } from 'lit';
import type { TemplateResult } from 'lit';
import { bellIcon } from '../../../src/lib/icons';
import {
    isRead,
    redirectAction,
    type Notification,
    type NotificationRequest,
} from '../../../src/lib/notifications-api';
import { notificationsMachine } from '../../../src/lib/notifications.machine';
import { PopupController } from '../../../src/lib/popup-controller';
import { flagProperty, textProperty } from '../../../src/lib/properties';
import { postTo, safeLink } from '../../../src/lib/safe-url';
import { sharedStyles } from '../../../src/lib/shared-styles';
import { ActorController } from '../../../src/state/actor-controller';

const MENU = 'notifications';

/**
 * A bell with the number of the user's notifications, which opens a list of them.
 * docs/en/developer/COMPONENTS.md describes its attributes, slot, parts and custom properties.
 *
 * The panel is a disclosure with links in it, not an ARIA menu: what it lists are links, and a
 * page can put any content into its `empty` slot.
 */
export class NotificationIcon extends LitElement {
    static override properties: PropertyDeclarations = {
        debug: flagProperty('debug'),
        tokenOrigins: textProperty('token-origins', ''),
        userInfoApiUrl: textProperty('user-info-api-url', '/uPortal/api/v5-1/userinfo'),
        notificationApiUrl: textProperty(
            'notification-api-url',
            '/NotificationPortlet/api/v2/notifications',
        ),
        seeAllNotificationsUrl: textProperty(
            'see-all-notifications-url',
            '/uPortal/p/notification',
        ),
        countAllNotifications: flagProperty('count-all-notifications'),
        navigationStrategy: textProperty('navigation-strategy', 'link'),
    };

    static override styles = [
        sharedStyles,
        css`
            .dropdown {
                position: relative;
            }

            /* In the middle of a line of text, like the links next to it in the page header */
            .btn-icon {
                display: inline-block;
                position: relative;
                vertical-align: middle;
                inline-size: 26px;
                block-size: 25px;
                margin: 0;
                padding: 0;
                border: 0;
                line-height: 0;
                background: transparent;
                color: var(--notif-icon-fg-color, #fff);
            }

            .btn-icon:hover {
                color: var(--notif-icon-fg-hover-color, #fff);
            }

            .btn-icon svg {
                inline-size: 2rem;
                block-size: 2rem;
                margin-inline: calc(50% - 1rem);
            }

            .count {
                position: absolute;
                inset-block-start: -0.25rem;
                inset-inline-end: calc(4px - 0.75rem);
                inline-size: 1.5rem;
                block-size: 1.5rem;
                border-radius: 50%;
                font-size: 1.1rem;
                line-height: 1.5rem;
                text-align: center;
                color: var(--notif-icon-fg-alert-color, #fff);
                background-color: var(--notif-icon-bg-alert-color, #dc3545);
            }

            .dropdown-menu {
                position: absolute;
                inset-block-start: 100%;
                inset-inline-start: 0;
                z-index: 1000;
                inline-size: max-content;
                min-inline-size: 10rem;
                max-inline-size: min(30rem, 100vw - 16px);
                margin: 0.125rem 0 0;
                border: 1px solid rgb(0 0 0 / 15%);
                border-radius: 0.25rem;
                background: var(--notif-heading-bg-color, #e5e5e5);
                color: #212529;
                text-align: start;
            }

            .dropdown-header {
                margin: 0;
                padding: 1rem;
                font-size: 1.5rem;
                font-weight: normal;
                line-height: 1.5;
                text-align: center;
                color: var(--notif-heading-text-color, #56606a);
            }

            ul {
                margin: 0;
                padding: 0;
                list-style: none;
            }

            .dropdown-item {
                display: block;
                inline-size: 100%;
                padding: 1rem 1.5rem;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
                font-size: 1.1rem;
                line-height: 1.5;
                border: 0;
                border-block-start: 1px solid var(--notif-item-border-color, #e5e5e5);
                background: transparent;
                color: inherit;
                text-align: start;
                text-decoration: none;
            }

            a.dropdown-item:hover,
            button.dropdown-item:hover {
                text-decoration: underline;
            }

            /* The panel cuts off an outline that is drawn around an item */
            .dropdown-item:focus-visible {
                outline-offset: -2px;
            }

            .text-center {
                text-align: center;
            }

            .unread {
                background-color: var(--notif-unread-bg-color, aliceblue);
            }

            .read {
                background-color: var(--notif-read-bg-color, #fff);
            }
        `,
    ];

    declare debug: boolean;
    declare tokenOrigins: string;
    declare userInfoApiUrl: string;
    declare notificationApiUrl: string;
    declare seeAllNotificationsUrl: string;
    declare countAllNotifications: boolean;
    declare navigationStrategy: string;

    readonly #notifications = new ActorController(this, notificationsMachine, {
        input: () => {
            this.#requested = JSON.stringify(this.#request);
            return { request: this.#request };
        },
        selector: ({ context }) => context.notifications,
    });

    readonly #popup = new PopupController(this);

    /** What the notifications were last asked for with. */
    #requested = '';

    constructor() {
        super();
        this.debug = false;
        this.tokenOrigins = '';
        this.userInfoApiUrl = '/uPortal/api/v5-1/userinfo';
        this.notificationApiUrl = '/NotificationPortlet/api/v2/notifications';
        this.seeAllNotificationsUrl = '/uPortal/p/notification';
        this.countAllNotifications = false;
        this.navigationStrategy = 'link';
    }

    get #request(): NotificationRequest {
        return {
            notificationApiUrl: this.notificationApiUrl,
            userInfoApiUrl: this.userInfoApiUrl,
            debug: this.debug,
            tokenOrigins: this.tokenOrigins,
        };
    }

    protected override willUpdate(): void {
        // Also at the first update: the actor starts when the element connects, and a page can set
        // attributes and properties after that
        const requested = JSON.stringify(this.#request);
        if (requested !== this.#requested) {
            this.#requested = requested;
            this.#notifications.send({ type: 'request.changed', request: this.#request });
        }
    }

    protected override render(): TemplateResult {
        const notifications = this.#notifications.selected;
        const count = this.countAllNotifications
            ? notifications.length
            : notifications.filter((notification) => !isRead(notification)).length;
        const open = this.#popup.isOpen(MENU);
        return html`<div class="dropdown" @keydown=${this.#onKeydown} @focusout=${this.#onFocusout}>
            <button
                type="button"
                id="dropdownMenuButton"
                class="btn-icon"
                part="button"
                data-popup-button
                aria-expanded=${open ? 'true' : 'false'}
                aria-label="Notifications: ${count} ${this.countAllNotifications ? 'in total' : 'unread'}"
                @click=${this.#onToggle}
            >
                ${bellIcon}${
                    count > 0
                        ? html`<span class="count" part="count">${count < 10 ? count : '*'}</span>`
                        : nothing
                }
            </button>
            ${open ? this.#panel(notifications) : nothing}
        </div>`;
    }

    #panel(notifications: readonly Notification[]): TemplateResult {
        return html`<div
            class="dropdown-menu"
            part="menu"
            role="group"
            aria-labelledby="heading"
            data-popup-panel
        >
            <h3 class="dropdown-header" part="heading" id="heading">Notifications</h3>
            ${
                notifications.length === 0
                    ? html`<slot name="empty"
                          ><div class="dropdown-item" part="item">
                              no unread notifications
                          </div></slot
                      >`
                    : html`<ul>
                          ${notifications.map(
                              (notification) => html`<li>${this.#item(notification)}</li>`,
                          )}
                      </ul>`
            }
            <a
                class="dropdown-item text-center"
                part="item see-all"
                data-popup-item
                href=${safeLink(this.seeAllNotificationsUrl) ?? nothing}
                >See All Notifications</a
            >
        </div>`;
    }

    #item(notification: Notification): TemplateResult {
        const read = isRead(notification);
        const classes = `dropdown-item ${read ? 'read' : 'unread'}`;
        const part = `item ${read ? 'read' : 'unread'}`;
        // Not only the background tells them apart
        const text = html`${notification.title}${
            read ? nothing : html`<span class="visually-hidden"> (unread)</span>`
        }`;
        if (this.navigationStrategy === 'list') {
            return html`<a
                class=${classes}
                part=${part}
                data-popup-item
                href=${safeLink(this.#listAddress(notification)) ?? nothing}
                >${text}</a
            >`;
        }
        const action = redirectAction(notification);
        if (action !== undefined) {
            return html`<button
                type="button"
                class=${classes}
                part=${part}
                data-popup-item
                @click=${() => {
                    this.#popup.close();
                    postTo(action.apiUrl, '_self');
                }}
            >
                ${text}
            </button>`;
        }
        const href = safeLink(notification.url);
        if (href === undefined) {
            return html`<div class=${classes} part=${part}>${text}</div>`;
        }
        return html`<a
            class=${classes}
            part=${part}
            data-popup-item
            href=${href}
            target="_blank"
            rel="noopener noreferrer"
            @click=${this.#onLink}
            >${text}</a
        >`;
    }

    /** The page with all notifications, with this one highlighted by `<notification-list>`. */
    #listAddress({ id }: Notification): string {
        const page = this.seeAllNotificationsUrl;
        if (!id) {
            return page;
        }
        return `${page}${page.includes('?') ? '&' : '?'}highlight=${encodeURIComponent(id)}`;
    }

    readonly #onToggle = (): void => {
        this.#popup.toggle(MENU);
    };

    readonly #onKeydown = (event: KeyboardEvent): void => {
        this.#popup.onKeydown(event, MENU);
    };

    readonly #onFocusout = (event: FocusEvent): void => {
        this.#popup.onFocusout(event);
    };

    readonly #onLink = (): void => {
        this.#popup.close({ returnFocus: true });
    };
}

if (!customElements.get('notification-icon')) {
    customElements.define('notification-icon', NotificationIcon);
}

declare global {
    interface HTMLElementTagNameMap {
        'notification-icon': NotificationIcon;
    }
}
