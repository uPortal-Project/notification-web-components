import {
    css,
    html,
    LitElement,
    nothing,
    type PropertyDeclarations,
    type PropertyValues,
} from 'lit';
import type { TemplateResult } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';
import { commentIcon, moreIcon } from '../../../src/lib/icons';
import {
    isRead,
    type Notification,
    type NotificationAction,
    type NotificationRequest,
} from '../../../src/lib/notifications-api';
import { notificationsMachine, reportError } from '../../../src/lib/notifications.machine';
import { PopupController } from '../../../src/lib/popup-controller';
import { flagProperty, textProperty } from '../../../src/lib/properties';
import { notificationHtml } from '../../../src/lib/notification-html';
import { postTo, safeLink } from '../../../src/lib/safe-url';
import { sharedStyles } from '../../../src/lib/shared-styles';
import { ActorController } from '../../../src/state/actor-controller';
import { dueDate } from './dates';

const DEFAULT_COLORS: Readonly<Record<string, unknown>> = {
    Announcement: '#6649bb',
    Holds: '#487df9',
    'To-Do': '#c85a89',
};

function parseColors(colorMap: string): Readonly<Record<string, unknown>> {
    try {
        const colors: unknown = JSON.parse(colorMap);
        return { ...DEFAULT_COLORS, ...(typeof colors === 'object' ? colors : {}) };
    } catch (error) {
        reportError(error);
        return DEFAULT_COLORS;
    }
}

/**
 * Shows all of the user's notifications, each with its details, link and actions.
 * docs/en/developer/COMPONENTS.md describes its attributes, slots, parts and custom properties.
 */
export class NotificationList extends LitElement {
    static override properties: PropertyDeclarations = {
        debug: flagProperty('debug'),
        tokenOrigins: textProperty('token-origins', ''),
        oidcUrl: textProperty('oidc-url', '/uPortal/api/v5-1/userinfo'),
        notificationApiUrl: textProperty(
            'notification-api-url',
            '/NotificationPortlet/api/v2/notifications',
        ),
        colorMap: textProperty('color-map', '{}'),
    };

    static override styles = [
        sharedStyles,
        css`
            :host {
                line-height: 1.5;
                overflow-wrap: anywhere;
            }

            .notification-list-header {
                display: flex;
                justify-content: space-between;
                padding: 1rem 0;
                border-block-end: 1px solid rgb(0 0 0 / 10%);
            }

            .media {
                display: flex;
                align-items: flex-start;
                gap: 1rem;
                padding: 1.5rem;
                border-block-end: 1px solid #dee2e6;
                color: #212529;
            }

            .unread {
                background-color: var(--notif-unread-bg-color, aliceblue);
            }

            .read {
                background-color: var(--notif-read-bg-color, #fff);
            }

            .highlight {
                background-color: var(--notif-highlight-bg-color, honeydew);
            }

            .media-image {
                flex: none;
                inline-size: 40px;
                block-size: 40px;
                object-fit: cover;
                border-radius: 0.25rem;
            }

            .img-placeholder {
                color: var(--notif-list-icon-ph-color, #999);
            }

            .img-placeholder svg {
                inline-size: 100%;
                block-size: 100%;
            }

            .media-body {
                flex: 1;
                min-inline-size: 0;
            }

            h4 {
                margin: 0 0 0.5rem;
                font-size: 1.5rem;
                font-weight: bolder;
                line-height: 1.2;
            }

            p {
                margin: 0 0 1rem;
            }

            /* Scrolls what is wider, with room for the outline of a link at the edge */
            .body {
                overflow: auto;
                padding: 4px;
                margin: -4px -4px calc(1rem - 4px);
                color: #343a40;
            }

            /* It doesn't collapse with the margin of the body */
            .body > div > :is(p, ul, ol):last-child {
                margin-block-end: 0;
            }

            .body img {
                max-inline-size: 100%;
            }

            .past-due {
                color: #c82333;
            }

            .source {
                font-size: 80%;
                color: #5a6268;
            }

            p.media-link {
                margin: 0;
            }

            .media-link a,
            .body a {
                color: var(--notif-list-link-color, var(--bs-link-color, #0062cc));
            }

            .media-link a:not(:hover) {
                text-decoration: none;
            }

            .media-actions {
                position: relative;
                flex: none;
            }

            .btn-icon {
                inline-size: var(--notif-list-item-dd-width, 12px);
                /* Large enough to hit (WCAG 2.2 AA) */
                min-inline-size: 24px;
                block-size: var(--notif-list-item-dd-height, 28px);
                margin: 0;
                padding: 0;
                border: 0;
                background: transparent;
                color: #333;
            }

            .btn-icon svg {
                inline-size: 32px;
                block-size: 32px;
                margin-inline: calc(50% - 16px);
            }

            .dropdown-menu {
                position: absolute;
                inset-block-start: 0;
                inset-inline-end: 100%;
                z-index: 1000;
                inline-size: max-content;
                min-inline-size: 10rem;
                max-inline-size: min(30rem, 100vw - 16px);
                border: 1px solid rgb(0 0 0 / 15%);
                border-radius: 0.25rem;
                background: #fff;
            }

            .dropdown-item {
                display: block;
                inline-size: 100%;
                padding: 1rem 1.5rem;
                border: 0;
                font-size: 1.2rem;
                text-align: start;
                background: transparent;
                color: #212529;
            }

            .dropdown-item:hover,
            .dropdown-item:focus {
                background-color: #f8f9fa;
            }

            /* The panel cuts off an outline that is drawn around an item */
            .dropdown-item:focus-visible {
                outline-offset: -2px;
            }

            .message:empty {
                display: none;
            }
        `,
    ];

    declare debug: boolean;
    declare tokenOrigins: string;
    declare oidcUrl: string;
    declare notificationApiUrl: string;
    declare colorMap: string;

    readonly #notifications = new ActorController(this, notificationsMachine, {
        input: () => {
            this.#requested = JSON.stringify(this.#request);
            return { request: this.#request };
        },
    });

    readonly #popup = new PopupController(this);

    #colors: Readonly<Record<string, unknown>> = DEFAULT_COLORS;

    /** The images that failed to load, which a placeholder replaces. */
    readonly #brokenImages = new Set<string>();

    /** What the notifications were last asked for with. */
    #requested = '';

    constructor() {
        super();
        this.debug = false;
        this.tokenOrigins = '';
        this.oidcUrl = '/uPortal/api/v5-1/userinfo';
        this.notificationApiUrl = '/NotificationPortlet/api/v2/notifications';
        this.colorMap = '{}';
    }

    get #request(): NotificationRequest {
        return {
            notificationApiUrl: this.notificationApiUrl,
            userInfoApiUrl: this.oidcUrl,
            debug: this.debug,
            tokenOrigins: this.tokenOrigins,
        };
    }

    protected override willUpdate(changed: PropertyValues<this>): void {
        if (changed.has('colorMap')) {
            this.#colors = parseColors(this.colorMap);
        }
        // Also at the first update: the actor starts when the element connects, and a page can set
        // attributes and properties after that
        const requested = JSON.stringify(this.#request);
        if (requested !== this.#requested) {
            this.#requested = requested;
            this.#popup.close();
            this.#notifications.send({ type: 'request.changed', request: this.#request });
        }
    }

    protected override render(): TemplateResult {
        const { snapshot } = this.#notifications;
        const { notifications } = snapshot.context;
        // The portal redirects ?highlight= to the page's own parameter, pP_highlight
        const query = new URLSearchParams(window.location.search);
        const highlighted = query.get('highlight') ?? query.get('pP_highlight') ?? '';
        const empty = snapshot.matches({ settled: 'ready' }) && notifications.length === 0;
        return html`<div
            class="notification-list-container"
            aria-busy=${snapshot.matches('loading') ? 'true' : nothing}
        >
            <div class="notification-list-header" part="header"><slot name="header"></slot></div>
            <div class="notification-list-content">
                ${notifications.map((notification, index) =>
                    this.#item(
                        notification,
                        index,
                        highlighted !== '' && String(notification.id) === highlighted,
                    ),
                )}
                <div class="message" part="message" role="status">
                    ${empty ? 'No results found.' : nothing}
                </div>
                <div class="message" part="message" role="alert">${this.#failure()}</div>
            </div>
            <div class="notification-list-footer" part="footer"><slot name="footer"></slot></div>
        </div>`;
    }

    #failure(): string | typeof nothing {
        const { snapshot } = this.#notifications;
        if (snapshot.matches({ settled: { failed: 'authorization' } })) {
            return 'There was a problem authorizing this request.';
        }
        if (snapshot.matches({ settled: 'failed' })) {
            return 'There was a problem retrieving notifications.';
        }
        return nothing;
    }

    #item(notification: Notification, index: number, highlighted: boolean): TemplateResult {
        const { id, title, body, source, url, linkText, attributes, availableActions } =
            notification;
        const read = isRead(notification);
        const state = `${read ? 'read' : 'unread'}${highlighted ? ' highlight' : ''}`;
        const categories = attributes?.['category'] ?? [];
        const due = dueDate(notification.dueDate);
        const href = safeLink(url);
        return html`<article
            id=${id || nothing}
            aria-current=${highlighted ? 'true' : nothing}
            aria-label=${title || nothing}
        >
            <div class="media ${state}" part="item ${state}">
                ${this.#image(notification, categories[0])}
                <div class="media-body">
                    ${
                        title
                            ? html`<h4 part="heading">
                                  ${title}${
                                      read
                                          ? nothing
                                          : html`<span class="visually-hidden"> (unread)</span>`
                                  }
                              </h4>`
                            : nothing
                    }
                    ${
                        body
                            ? html`<div class="body" part="body">${notificationHtml(body)}</div>`
                            : nothing
                    }
                    ${
                        categories.length > 0 || due !== undefined
                            ? html`<p>
                                  ${categories.join(', ')}${
                                      categories.length > 0 && due !== undefined ? ' - ' : ''
                                  }${
                                      due === undefined
                                          ? nothing
                                          : html`<span class=${due.past ? 'past-due' : ''}
                                                >${due.text}</span
                                            >`
                                  }
                              </p>`
                            : nothing
                    }
                    ${source ? html`<p class="source">Source: <cite>${source}</cite></p>` : nothing}
                    ${
                        href === undefined
                            ? nothing
                            : html`<p class="media-link">
                                  <a
                                      part="link"
                                      href=${href}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      >${linkText || url}</a
                                  >
                              </p>`
                    }
                </div>
                ${
                    availableActions?.length
                        ? this.#actions(availableActions, index, title)
                        : nothing
                }
            </div>
        </article>`;
    }

    #image({ image }: Notification, category: string | undefined): TemplateResult {
        if (image && !this.#brokenImages.has(image)) {
            return html`<img
                class="media-image"
                src=${image}
                alt=""
                @error=${() => {
                    this.#brokenImages.add(image);
                    this.requestUpdate();
                }}
            />`;
        }
        const color = category === undefined ? undefined : this.#colors[category];
        return html`<div
            class="media-image img-placeholder"
            part="placeholder"
            style=${styleMap({ color: typeof color === 'string' ? color : null })}
        >
            ${commentIcon}
        </div>`;
    }

    #actions(
        actions: readonly NotificationAction[],
        index: number,
        title: string | null | undefined,
    ): TemplateResult {
        const key = String(index);
        const open = this.#popup.isOpen(key);
        return html`<div
            class="media-actions"
            @keydown=${(event: KeyboardEvent) => {
                this.#popup.onKeydown(event, key);
            }}
            @focusout=${this.#onFocusout}
        >
            <button
                type="button"
                class="btn-icon"
                part="actions-button"
                data-popup-button
                aria-haspopup="menu"
                aria-expanded=${open ? 'true' : 'false'}
                aria-label=${title ? `Actions for ${title}` : 'Actions'}
                @click=${() => {
                    this.#popup.toggle(key, 'first');
                }}
            >
                ${moreIcon}
            </button>
            ${
                open
                    ? html`<div
                          class="dropdown-menu"
                          part="menu"
                          role="menu"
                          aria-label=${title ? `Actions for ${title}` : 'Actions'}
                          data-popup-panel
                      >
                          ${actions.map(
                              (action) =>
                                  html`<button
                                      type="button"
                                      class="dropdown-item"
                                      part="action"
                                      role="menuitem"
                                      tabindex="-1"
                                      data-popup-item
                                      @click=${() => {
                                          this.#popup.close({ returnFocus: true });
                                          postTo(action.apiUrl, '_blank');
                                      }}
                                  >
                                      ${action.label}
                                  </button>`,
                          )}
                      </div>`
                    : nothing
            }
        </div>`;
    }

    readonly #onFocusout = (event: FocusEvent): void => {
        this.#popup.onFocusout(event);
    };
}

if (!customElements.get('notification-list')) {
    customElements.define('notification-list', NotificationList);
}

declare global {
    interface HTMLElementTagNameMap {
        'notification-list': NotificationList;
    }
}
