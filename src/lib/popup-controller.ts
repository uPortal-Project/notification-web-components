import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { ActorController } from '../state/actor-controller';
import { supply } from '../state/supply';
import { popupMachine, type PopupEnd, type PopupMachine } from './popup.machine';

/** Room to leave between a popup and the edge of the window, in px. */
const MARGIN = 8;

const STEPS: Readonly<Record<string, (index: number, count: number) => number>> = {
    ArrowDown: (index, count) => (index + 1) % count,
    ArrowUp: (index, count) => (index <= 0 ? count : index) - 1,
    Home: () => 0,
    End: (_index, count) => count - 1,
};

/**
 * Connects the popups in an element to popup.machine.ts. A popup is a button
 * (`data-popup-button`) and a panel (`data-popup-panel`), whose `data-popup-item`s the arrow keys
 * walk through. Escape, a click or focus elsewhere, and the button close it. The template renders
 * the panel for the popup that is open.
 */
export class PopupController implements ReactiveController {
    readonly #host: ReactiveControllerHost & HTMLElement;
    readonly #popup: ActorController<PopupMachine, string | undefined>;

    constructor(host: ReactiveControllerHost & HTMLElement) {
        this.#host = host;
        // Before the actor's own controller, so that a panel is in its place before the focus moves
        host.addController(this);
        this.#popup = new ActorController(
            host,
            supply(
                popupMachine.provide({
                    guards: {
                        isOutside: (_, { path }) => {
                            const popup = this.#part('panel')?.parentElement;
                            return popup !== null && popup !== undefined && !path.includes(popup);
                        },
                    },
                }),
                {
                    focusButton: () => this.#part('button')?.focus(),
                    focusItem: (_, { index }) => {
                        this.#focusItem(index);
                    },
                    keepInWindow: () => {
                        this.#keepInWindow();
                    },
                },
            ),
            {
                selector: ({ context }) => context.openKey,
                effects: {
                    'item.focus.requested': ({ index }) => {
                        this.#focusItem(index);
                    },
                },
            },
        );
        // After the actor's own controller, which then keeps the event until the host is back. The
        // actor itself would lose it when the host leaves during one of its actions
        host.addController({
            hostDisconnected: () => {
                this.close();
            },
        });
    }

    isOpen(key: string): boolean {
        return this.#popup.selected === key;
    }

    /** Opens the popup, or closes it. A keyboard user lands on the first item of a menu. */
    toggle(key: string, focus?: PopupEnd): void {
        this.#popup.send({ type: 'toggle', key, focus });
    }

    close({ returnFocus = false } = {}): void {
        this.#popup.send({ type: 'close', returnFocus });
    }

    /** Closes the popup and posts to the address of the item that the user chose. */
    choose(
        address: string | null | undefined,
        target: '_self' | '_blank',
        { returnFocus = false } = {},
    ): void {
        this.#popup.send({ type: 'choose', address, target, returnFocus });
    }

    /** For the element around the button and the panel. */
    onKeydown(event: KeyboardEvent, key: string): void {
        if (event.key === 'Escape' && this.isOpen(key)) {
            event.preventDefault();
            event.stopPropagation();
            this.close({ returnFocus: true });
            return;
        }
        // A menu is one stop for Tab: it goes on from the button
        if (event.key === 'Tab' && this.#items().some((item) => item.tabIndex < 0)) {
            this.close({ returnFocus: true });
            return;
        }
        const step = STEPS[event.key];
        if (step === undefined || !(event.target instanceof HTMLElement)) {
            return;
        }
        if (!this.isOpen(key)) {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                const focus = event.key === 'ArrowDown' ? 'first' : 'last';
                this.#popup.send({ type: 'open', key, focus });
            }
            return;
        }
        const items = this.#items();
        if (items.length > 0) {
            event.preventDefault();
            const index = step(items.indexOf(event.target), items.length);
            this.#popup.send({ type: 'move', index });
        }
    }

    /** For the element around the button and the panel: closes when focus moves elsewhere. */
    onFocusout(event: FocusEvent): void {
        const { currentTarget, relatedTarget } = event;
        if (
            relatedTarget instanceof Node &&
            currentTarget instanceof Node &&
            !currentTarget.contains(relatedTarget) &&
            // Content of the page in a slot of the panel
            !this.#host.contains(relatedTarget)
        ) {
            this.close();
        }
    }

    /** What holds while a popup is open, as its content can change at every update. */
    hostUpdated(): void {
        if (!this.#host.isConnected || this.#popup.selected === undefined) {
            return;
        }
        if (this.#part('panel') === null) {
            // The host has other content now, without this popup
            this.close();
        } else {
            this.#keepInWindow();
        }
    }

    #part(part: 'button' | 'panel'): HTMLElement | null {
        const popup = this.#host.shadowRoot?.querySelector('[data-popup-panel]')?.parentElement;
        return popup?.querySelector<HTMLElement>(`[data-popup-${part}]`) ?? null;
    }

    #items(): HTMLElement[] {
        return [...(this.#part('panel')?.querySelectorAll<HTMLElement>('[data-popup-item]') ?? [])];
    }

    /** Counts from the end if the index is negative. */
    #focusItem(index: number): void {
        this.#items().at(index)?.focus();
    }

    /** Moves a panel that would stick out of the window back into it. */
    #keepInWindow(): void {
        const panel = this.#part('panel');
        if (panel === null) {
            return;
        }
        // Where it is without the shift. WebKit gives the old place right after the shift is removed
        const shift = Number.parseFloat(panel.style.translate) || 0;
        const rect = panel.getBoundingClientRect();
        const left = rect.left - shift;
        const right = rect.right - shift;
        const overRight = right - (document.documentElement.clientWidth - MARGIN);
        if (overRight > 0) {
            panel.style.translate = `${-Math.min(overRight, Math.max(left - MARGIN, 0))}px`;
        } else if (left < 0) {
            panel.style.translate = `${MARGIN - left}px`;
        } else {
            panel.style.translate = '';
        }
    }
}
