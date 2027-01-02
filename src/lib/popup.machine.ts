import { assertEvent, assign, fromCallback, setup } from 'xstate';
import { postTo } from './safe-url';

export type PopupEvent =
    /** The button of a popup. */
    | { readonly type: 'toggle'; readonly key: string; readonly focus?: PopupEnd | undefined }
    /** An arrow key on the button of a popup that is closed. */
    | { readonly type: 'open'; readonly key: string; readonly focus: PopupEnd }
    | { readonly type: 'close'; readonly returnFocus?: boolean | undefined }
    /** The user chose an item whose address the browser posts to. */
    | {
          readonly type: 'choose';
          readonly address: string | null | undefined;
          readonly target: '_self' | '_blank';
          readonly returnFocus?: boolean | undefined;
      }
    /** A key moves the focus to an item. */
    | { readonly type: 'move'; readonly index: number }
    | { readonly type: 'pointer.down'; readonly path: readonly EventTarget[] }
    | { readonly type: 'window.resized' };

export type PopupEnd = 'first' | 'last';

interface PopupContext {
    /** Which of the host's popups is open. */
    readonly openKey: string | undefined;
}

/** The first or last item gets the focus once the panel is rendered. */
interface ItemFocusRequested {
    readonly type: 'item.focus.requested';
    readonly index: number;
}

const popupSetup = setup({
    // oxlint-disable-next-line typescript/no-unnecessary-type-assertion, typescript/no-unsafe-type-assertion -- XState reads the machine's types from it
    types: {} as { context: PopupContext; events: PopupEvent; emitted: ItemFocusRequested },
    actors: {
        outside: fromCallback<PopupEvent>(({ sendBack }) => {
            const onPointerdown = (event: PointerEvent): void => {
                sendBack({ type: 'pointer.down', path: event.composedPath() });
            };
            const onResize = (): void => {
                sendBack({ type: 'window.resized' });
            };
            document.addEventListener('pointerdown', onPointerdown);
            window.addEventListener('resize', onResize);
            return () => {
                document.removeEventListener('pointerdown', onPointerdown);
                window.removeEventListener('resize', onResize);
            };
        }),
    },
    actions: {
        // The host provides the next three, which need its elements as they are now: the focus moves
        // before the panel goes, or between items that are there
        focusButton: () => undefined,
        /** Counts from the end if the index is negative. */
        focusItem: (_args, _params: { readonly index: number }) => undefined,
        keepInWindow: () => undefined,
        post: (
            _,
            { address, target }: Pick<PopupEvent & { type: 'choose' }, 'address' | 'target'>,
        ) => {
            postTo(address, target);
        },
    },
    guards: {
        isOpenKey: ({ context }, { key }: { readonly key: string }) => context.openKey === key,
        isOutside: (_args, _params: { readonly path: readonly EventTarget[] }) => false,
        returnsFocus: (_, { returnFocus }: { readonly returnFocus?: boolean | undefined }) =>
            returnFocus === true,
    },
});

const open = popupSetup.enqueueActions(({ enqueue, event }) => {
    assertEvent(event, ['toggle', 'open']);
    enqueue.assign({ openKey: event.key });
    if (event.focus !== undefined) {
        enqueue.emit({ type: 'item.focus.requested', index: event.focus === 'first' ? 0 : -1 });
    }
});

/**
 * Opens and closes the popups of an element, one at a time: `closed`, or `open`. What it does to
 * the elements of the popup are actions and effects of the host, see popup-controller.ts.
 */
export const popupMachine = popupSetup.createMachine({
    id: 'popup',
    context: { openKey: undefined },
    initial: 'closed',
    states: {
        closed: {
            on: {
                toggle: {
                    target: 'open',
                    actions: open,
                },
                open: {
                    target: 'open',
                    actions: open,
                },
            },
        },
        open: {
            invoke: { src: 'outside' },
            exit: assign({ openKey: undefined }),
            on: {
                toggle: [
                    {
                        guard: { type: 'isOpenKey', params: ({ event }) => event },
                        target: 'closed',
                    },
                    { actions: open },
                ],
                // Another popup of the host
                open: { actions: open },
                close: [
                    {
                        guard: { type: 'returnsFocus', params: ({ event }) => event },
                        target: 'closed',
                        actions: 'focusButton',
                    },
                    { target: 'closed' },
                ],
                choose: [
                    {
                        guard: { type: 'returnsFocus', params: ({ event }) => event },
                        target: 'closed',
                        actions: ['focusButton', { type: 'post', params: ({ event }) => event }],
                    },
                    {
                        target: 'closed',
                        actions: { type: 'post', params: ({ event }) => event },
                    },
                ],
                move: { actions: { type: 'focusItem', params: ({ event }) => event } },
                'pointer.down': {
                    guard: { type: 'isOutside', params: ({ event }) => event },
                    target: 'closed',
                },
                'window.resized': { actions: 'keepInWindow' },
            },
        },
    },
});

export type PopupMachine = typeof popupMachine;
