import { css, html, LitElement, nothing, type PropertyDeclarations } from 'lit';
import type { TemplateResult } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import type {
    Notification,
    NotificationAction,
    NotificationRequest,
} from '../../../src/lib/notifications-api';
import { reportError } from '../../../src/lib/notifications.machine';
import { flagProperty, textProperty } from '../../../src/lib/properties';
import { notificationHtml } from '../../../src/lib/notification-html';
import { safeAction } from '../../../src/lib/safe-url';
import { sharedStyles } from '../../../src/lib/shared-styles';
import { ActorController } from '../../../src/state/actor-controller';
import { needsAnswer, notificationModalMachine } from './notification-modal.machine';

/**
 * Shows the user's notifications in a modal dialog, one at a time. The user closes each one, or
 * chooses one of its actions if it has any. docs/en/developer/COMPONENTS.md describes its
 * attributes, parts and custom properties.
 */
export class NotificationModal extends LitElement {
    static override properties: PropertyDeclarations = {
        debug: flagProperty('debug'),
        tokenOrigins: textProperty('token-origins', ''),
        userInfoApiUrl: textProperty('user-info-api-url', '/uPortal/api/v5-1/userinfo'),
        notificationApiUrl: textProperty(
            'notification-api-url',
            '/NotificationPortlet/api/v2/notifications',
        ),
        filter: textProperty('filter', ''),
    };

    static override styles = [
        sharedStyles,
        css`
            dialog {
                inline-size: calc(100% - 1rem);
                max-inline-size: var(--notif-modal-width, 500px);
                max-block-size: calc(100% - 3.5rem);
                margin: 1.75rem auto auto;
                padding: 0;
                border: 1px solid var(--bs-border-color-translucent, rgb(0 0 0 / 20%));
                border-radius: var(--notif-modal-border-radius, var(--bs-border-radius-lg, 0.3rem));
                background-color: var(--notif-modal-bg-color, var(--bs-body-bg, #fff));
                color: var(--notif-modal-text-color, var(--bs-body-color, #212529));
                line-height: 1.5;
                overflow-wrap: anywhere;
                overscroll-behavior: contain;
            }

            dialog::backdrop {
                background-color: var(--notif-modal-backdrop-color, rgb(0 0 0 / 50%));
            }

            .modal-header {
                display: flex;
                align-items: flex-start;
                justify-content: space-between;
                padding: 1rem;
                border-block-end: 1px solid
                    var(--notif-modal-border-color, var(--bs-border-color, #dee2e6));
            }

            h2 {
                margin: 0;
                font-size: 1.25rem;
                font-weight: 500;
            }

            /* It has the focus only so that a screen reader starts here */
            h2:focus {
                outline: none;
            }

            .close {
                flex: none;
                inline-size: 24px;
                block-size: 24px;
                margin-inline-start: 1rem;
                padding: 0;
                border: 0;
                font-size: 24px;
                line-height: 1;
                background: transparent;
                color: inherit;
            }

            .modal-body {
                padding: 1rem;
            }

            .modal-body img {
                max-inline-size: 100%;
            }

            .modal-footer {
                display: flex;
                flex-wrap: wrap;
                justify-content: flex-end;
                gap: 0.25rem;
                padding: 1rem;
                border-block-start: 1px solid
                    var(--notif-modal-border-color, var(--bs-border-color, #dee2e6));
            }

            /* As the primary buttons of uPortal's skin. It gives them these colors itself and leaves
               Bootstrap's --bs-primary as it was, so that one would not match. */
            .action {
                padding: 6px 12px;
                border: 1px solid var(--notif-modal-action-border-color, #2e6da4);
                border-radius: 4px;
                line-height: calc(20 / 14);
                background-color: var(--notif-modal-action-bg-color, #337ab7);
                color: var(--notif-modal-action-text-color, #fff);
            }

            /* A shade over the background only, so that the text keeps its contrast */
            .action:hover {
                background-image: linear-gradient(rgb(0 0 0 / 10%), rgb(0 0 0 / 10%));
            }
        `,
    ];

    declare debug: boolean;
    declare tokenOrigins: string;
    declare userInfoApiUrl: string;
    declare notificationApiUrl: string;
    declare filter: string;

    readonly #modal = new ActorController(this, notificationModalMachine, {
        input: () => {
            this.#requested = JSON.stringify(this.#request);
            return { request: this.#request };
        },
        selector: ({ context }) => context.queue[0],
    });

    /** The notification that the dialog was opened for, or last moved its focus to. */
    #announced: Notification | undefined;

    /** A click on the backdrop has to begin and end there, unlike one that selects text. */
    #pressedBackdrop = false;

    /** What the notifications were last asked for with. */
    #requested = '';

    constructor() {
        super();
        this.debug = false;
        this.tokenOrigins = '';
        this.userInfoApiUrl = '/uPortal/api/v5-1/userinfo';
        this.notificationApiUrl = '/NotificationPortlet/api/v2/notifications';
        this.filter = '';
    }

    get #request(): NotificationRequest {
        return {
            notificationApiUrl: this.notificationApiUrl,
            filter: this.filter,
            userInfoApiUrl: this.userInfoApiUrl,
            debug: this.debug,
            tokenOrigins: this.tokenOrigins,
        };
    }

    override connectedCallback(): void {
        super.connectedCallback();
        // A move in the page takes an open dialog out of the top layer; updated() restores it
        this.requestUpdate();
    }

    protected override willUpdate(): void {
        // Also at the first update: the actor starts when the element connects, and a page can set
        // attributes and properties after that
        const requested = JSON.stringify(this.#request);
        if (requested !== this.#requested) {
            this.#requested = requested;
            this.#modal.send({ type: 'request.changed', request: this.#request });
        }
    }

    protected override render(): TemplateResult {
        const notification = this.#modal.selected;
        return html`<dialog
            part="dialog"
            aria-labelledby="title"
            aria-describedby="body"
            closedby=${needsAnswer(notification) ? 'none' : 'closerequest'}
            @cancel=${this.#onCancel}
            @close=${this.#onClose}
            @pointerdown=${this.#onPointerdown}
            @pointerup=${this.#onPointerup}
            @click=${this.#onClick}
        >
            ${notification === undefined ? nothing : this.#content(notification)}
        </dialog>`;
    }

    // The form is inside another element, because Lit removes nodes with their own remove(), and a
    // form with a field of that name doesn't have it
    #content(notification: Notification): TemplateResult {
        const { title, body, availableActions } = notification;
        // Keyed, so that what the user typed into one notification isn't there in the next
        return html`${keyed(
            notification,
            html`<div class="modal-header" part="header">
                    <h2 id="title" part="heading" tabindex="-1">${withoutTags(title ?? '')}</h2>
                    ${
                        needsAnswer(notification)
                            ? nothing
                            : html`<button
                                  type="button"
                                  class="close"
                                  part="close"
                                  aria-label="Close"
                                  @click=${this.#dismiss}
                              >
                                  <span aria-hidden="true">&times;</span>
                              </button>`
                    }
                </div>
                <div class="modal-body" id="body" part="body">
                    <form method="POST" @submit=${this.#onSubmit}>
                        ${body ? notificationHtml(body, { fieldsOnly: true }) : nothing}
                    </form>
                </div>
                ${
                    needsAnswer(notification)
                        ? html`<div class="modal-footer" part="footer">
                              ${availableActions?.map(
                                  (action) =>
                                      html`<button
                                          type="button"
                                          class="action"
                                          part="action"
                                          @click=${() => {
                                              this.#answer(notification, action);
                                          }}
                                      >
                                          ${action.label}
                                      </button>`,
                              )}
                          </div>`
                        : nothing
                }`,
        )}`;
    }

    protected override updated(): void {
        const dialog = this.renderRoot.querySelector('dialog');
        const notification = this.#modal.selected;
        if (dialog === null || !this.isConnected) {
            return;
        }
        if (notification === undefined) {
            this.#announced = undefined;
            // Gives the focus back to where it was
            dialog.close();
            return;
        }
        const shown = dialog.matches(':modal');
        if (!shown) {
            // Open but not modal: the element moved in the page
            dialog.close();
            dialog.showModal();
        }
        if (!shown || this.#announced !== notification) {
            this.#announced = notification;
            dialog.querySelector('h2')?.focus();
        }
    }

    /** Sends the fields in the notification with the chosen action, then shows the next one. */
    #answer({ redirect }: Notification, { apiUrl }: NotificationAction): void {
        const form = this.renderRoot.querySelector('form');
        const address = safeAction(apiUrl);
        if (form === null || address === undefined) {
            reportError(new Error(`notification action without a usable address: ${apiUrl}`));
        } else if (redirect === true) {
            // Not form.action and form.submit(), which a field of that name would hide
            Element.prototype.setAttribute.call(form, 'action', address);
            HTMLFormElement.prototype.submit.call(form);
        } else {
            fetch(address, {
                method: 'POST',
                mode: 'same-origin',
                credentials: 'same-origin',
                body: new FormData(form),
            }).catch(reportError);
        }
        this.#modal.send({ type: 'answer' });
    }

    readonly #dismiss = (): void => {
        this.#modal.send({ type: 'dismiss' });
    };

    /** Escape closes the notification, not the dialog: there may be another one. */
    readonly #onCancel = (event: Event): void => {
        // Not the one of a file field, whose picker was closed
        if (event.target !== event.currentTarget) {
            return;
        }
        event.preventDefault();
        this.#dismiss();
    };

    /** The browser can close the dialog without asking; updated() opens it for the next one. */
    readonly #onClose = (): void => {
        this.requestUpdate();
    };

    /** The contents cover the whole dialog, so an event on the dialog itself is on the backdrop. */
    readonly #onPointerdown = (event: PointerEvent): void => {
        this.#pressedBackdrop = event.target === event.currentTarget;
    };

    readonly #onPointerup = (event: PointerEvent): void => {
        this.#pressedBackdrop &&= event.target === event.currentTarget;
    };

    readonly #onClick = (event: MouseEvent): void => {
        if (this.#pressedBackdrop && event.target === event.currentTarget) {
            this.#dismiss();
        }
        this.#pressedBackdrop = false;
    };

    /** Enter in a field must not send the form to the address of the page. */
    readonly #onSubmit = (event: SubmitEvent): void => {
        event.preventDefault();
    };
}

/** The title as text. Some sources put tags in it, which the dialog has always left out. */
function withoutTags(title: string): string {
    return title.replace(/<[^>]+>/g, '');
}

if (!customElements.get('notification-modal')) {
    customElements.define('notification-modal', NotificationModal);
}

declare global {
    interface HTMLElementTagNameMap {
        'notification-modal': NotificationModal;
    }
}
