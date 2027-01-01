import type { ReactiveController, ReactiveControllerHost } from 'lit';

/** Room to leave between a popup and the edge of the window, in px. */
const MARGIN = 8;

const STEPS: Readonly<Record<string, (index: number, count: number) => number>> = {
    ArrowDown: (index, count) => (index + 1) % count,
    ArrowUp: (index, count) => (index <= 0 ? count : index) - 1,
    Home: () => 0,
    End: (_index, count) => count - 1,
};

/**
 * Opens and closes one of the popups in an element: a button (`data-popup-button`) and a panel
 * (`data-popup-panel`), whose `data-popup-item`s the arrow keys walk through. Escape, a click or
 * focus elsewhere, and the button close it. The template renders the panel for the `openKey`.
 */
export class PopupController implements ReactiveController {
    readonly #host: ReactiveControllerHost & HTMLElement;
    #openKey: string | undefined;
    /** The item to focus once the panel is rendered. */
    #focusAfterOpen: 'first' | 'last' | undefined;

    constructor(host: ReactiveControllerHost & HTMLElement) {
        this.#host = host;
        host.addController(this);
    }

    isOpen(key: string): boolean {
        return this.#openKey === key;
    }

    /** Opens the popup, or closes it. A keyboard user lands on the first item of a menu. */
    toggle(key: string, focus?: 'first'): void {
        if (this.isOpen(key)) {
            this.close();
        } else {
            this.#open(key, focus);
        }
    }

    close({ returnFocus = false } = {}): void {
        if (this.#openKey === undefined) {
            return;
        }
        if (returnFocus) {
            this.#part('button')?.focus();
        }
        this.#openKey = undefined;
        this.#host.requestUpdate();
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
                this.#open(key, event.key === 'ArrowDown' ? 'first' : 'last');
            }
            return;
        }
        const items = this.#items();
        if (items.length > 0) {
            event.preventDefault();
            items[step(items.indexOf(event.target), items.length)]?.focus();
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

    hostConnected(): void {
        document.addEventListener('pointerdown', this.#onPointerdown);
        window.addEventListener('resize', this.#keepInWindow);
    }

    hostDisconnected(): void {
        document.removeEventListener('pointerdown', this.#onPointerdown);
        window.removeEventListener('resize', this.#keepInWindow);
        this.close();
    }

    hostUpdated(): void {
        // At every update: the panel can get other content while it is open
        this.#keepInWindow();
        if (this.#focusAfterOpen !== undefined) {
            const items = this.#items();
            items.at(this.#focusAfterOpen === 'first' ? 0 : -1)?.focus();
            this.#focusAfterOpen = undefined;
        }
    }

    #open(key: string, focus?: 'first' | 'last'): void {
        this.#openKey = key;
        this.#focusAfterOpen = focus;
        this.#host.requestUpdate();
    }

    #part(part: 'button' | 'panel'): HTMLElement | null {
        const popup = this.#host.shadowRoot?.querySelector('[data-popup-panel]')?.parentElement;
        return popup?.querySelector<HTMLElement>(`[data-popup-${part}]`) ?? null;
    }

    #items(): HTMLElement[] {
        return [...(this.#part('panel')?.querySelectorAll<HTMLElement>('[data-popup-item]') ?? [])];
    }

    /** Moves a panel that would stick out of the window back into it. */
    readonly #keepInWindow = (): void => {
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
    };

    readonly #onPointerdown = (event: PointerEvent): void => {
        const popup = this.#part('panel')?.parentElement;
        if (popup && !event.composedPath().includes(popup)) {
            this.close();
        }
    };
}
