import { css } from 'lit';

/**
 * What every component's shadow root needs. The components keep the look they had, which is the
 * one of Bootstrap 4, without its stylesheet: font and text color come from the page.
 */
export const sharedStyles = css`
    :host {
        display: block;
    }

    :host([hidden]) {
        display: none;
    }

    *,
    *::before,
    *::after {
        box-sizing: border-box;
    }

    svg {
        display: block;
    }

    button {
        font: inherit;
        cursor: pointer;
    }

    :focus-visible {
        outline: 2px solid var(--notif-focus-color, currentColor);
        outline-offset: 2px;
    }

    .visually-hidden {
        position: absolute;
        inline-size: 1px;
        block-size: 1px;
        margin: -1px;
        padding: 0;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
        border: 0;
    }
`;
